import { sendAlert } from "./alerts";
import { McpTimeoutError, StreamableHttpMcpClient } from "./mcp-client";
import { SupabaseAdminClient } from "./supabase";
import type { CallLogInsert, Env, McpCallResult, McpToolRow, SnapshotInsert } from "./types";

const CIRCUIT_FAIL_WINDOW_MS = 5 * 60 * 1000; // Lỗi liên tục 5 phút
const CIRCUIT_OPEN_DURATION_MS = 15 * 60 * 1000; // Ngắt gọi 15 phút
const STALE_SNAPSHOT_MS = 30 * 60 * 1000; // Cảnh báo nếu snapshot cũ hơn 30 phút

export default {
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(handleCron(controller.cron, env));
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({ ok: true, service: "hqt-mcp-worker", time: new Date().toISOString() });
    }

    // Cho phép admin/CI kích hoạt tay bằng Bearer secret
    if (request.method === "POST" && url.pathname.startsWith("/trigger/")) {
      const auth = request.headers.get("Authorization");
      if (!env.WORKER_TRIGGER_SECRET || auth !== `Bearer ${env.WORKER_TRIGGER_SECRET}`) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      const action = url.pathname.replace("/trigger/", "");
      if (action === "sync-tools") {
        const result = await syncToolRegistry(env);
        return Response.json({ ok: true, action, result });
      }
      if (action === "poll-snapshots") {
        const result = await pollDueSnapshots(env);
        return Response.json({ ok: true, action, result });
      }
      if (action === "cleanup") {
        const result = await runDailyCleanup(env);
        return Response.json({ ok: true, action, result });
      }
    }

    return Response.json({ error: "Not Found" }, { status: 404 });
  },
};

async function handleCron(cron: string, env: Env): Promise<void> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error("Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trong Worker secrets.");
    return;
  }

  if (cron === "0 */6 * * *") {
    await syncToolRegistry(env);
  } else if (cron === "0 2 * * *") {
    await runDailyCleanup(env);
  } else {
    // Mặc định mỗi 5 phút: gọi snapshot đến hạn + xuất bản bài hẹn giờ
    await pollDueSnapshots(env);
  }
}

/**
 * Cron 6 giờ: gọi `tools/list`, lưu vào `mcp_tools` kèm SHA-256 schema_hash.
 * Nếu schema đổi: tự tắt tool đó và gửi cảnh báo admin.
 */
async function syncToolRegistry(env: Env) {
  if (!env.HQT_MCP_URL) {
    return { skipped: true, reason: "Chưa cấu hình HQT_MCP_URL secret" };
  }

  const db = new SupabaseAdminClient(env);
  const existingTools = await db.getAllTools();
  const existingMap = new Map(existingTools.map((t) => [t.name, t]));

  const client = new StreamableHttpMcpClient(env.HQT_MCP_URL);
  const nowIso = new Date().toISOString();
  const upserts: Array<Partial<McpToolRow> & { name: string }> = [];
  const schemaChanged: string[] = [];

  try {
    const remoteTools = await client.listTools();

    for (const tool of remoteTools) {
      const inputSchema = tool.inputSchema ?? {};
      const outputSchema = tool.outputSchema ?? null;
      const schemaHash = await sha256Hex(
        stableStringify({ inputSchema, outputSchema })
      );
      const prev = existingMap.get(tool.name);

      if (prev && prev.schema_hash !== schemaHash) {
        schemaChanged.push(tool.name);
        upserts.push({
          name: tool.name,
          description: tool.description ?? prev.description,
          input_schema: inputSchema,
          output_schema: outputSchema,
          schema_hash: schemaHash,
          enabled: false, // Tự tắt tool khi schema đổi để tránh render sai cấu trúc
          last_error: `Schema đổi lúc ${nowIso}; đã tự tắt chờ admin kiểm tra.`,
          last_synced_at: nowIso,
        });
      } else {
        upserts.push({
          name: tool.name,
          description: tool.description ?? "",
          input_schema: inputSchema,
          output_schema: outputSchema,
          schema_hash: schemaHash,
          enabled: prev ? prev.enabled : false,
          usage: prev ? prev.usage : "widget",
          schedule_minutes: prev ? prev.schedule_minutes : 5,
          params: prev ? prev.params : {},
          last_synced_at: nowIso,
        });
      }
    }

    await db.upsertTools(upserts);

    if (schemaChanged.length > 0) {
      await sendAlert(
        env,
        "Schema MCP thay đổi — đã tự tắt tool",
        `Các tool bị thay đổi schema và tự tắt: ${schemaChanged.join(", ")}. Kiểm tra lại tại /admin/mcp.`
      );
    }

    return { synced: upserts.length, schemaChanged };
  } finally {
    await client.close();
  }
}

/**
 * Cron 5 phút:
 * 1. Xuất bản bài viết hẹn giờ đã đến hạn (`publish_scheduled_articles`)
 * 2. Mở 1 phiên MCP duy nhất, gọi tất cả tool đã bật và đến hạn (bỏ qua tool đang mở circuit breaker)
 * 3. Gộp kết quả snapshot & call log vào batch POST để không vượt giới hạn 50 subrequest/lần chạy
 */
async function pollDueSnapshots(env: Env) {
  const db = new SupabaseAdminClient(env);

  // Bước 1: Tự xuất bản bài hẹn giờ
  let publishedScheduled = 0;
  try {
    publishedScheduled = await db.rpc<number>("publish_scheduled_articles");
  } catch (err) {
    console.error("publish_scheduled_articles error:", (err as Error).message);
  }

  if (!env.HQT_MCP_URL) {
    return { publishedScheduled, skippedMcp: true, reason: "Chưa cấu hình HQT_MCP_URL" };
  }

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const tools = await db.getAllTools();
  const latestList = await db.getLatestSnapshots();
  const latestByTool = new Map(latestList.map((s) => [s.tool_name, Date.parse(s.fetched_at)]));

  const dueTools = tools.filter((t) => {
    if (!t.enabled) return false;
    // Kiểm tra circuit breaker
    if (t.circuit_open_until && Date.parse(t.circuit_open_until) > now) {
      return false;
    }
    const lastFetched = latestByTool.get(t.name) ?? 0;
    const intervalMs = Math.max(t.schedule_minutes, 1) * 60 * 1000;
    return now - lastFetched >= intervalMs - 15_000; // dung sai 15 giây
  });

  if (dueTools.length === 0) {
    await checkStaleSnapshots(env, tools, latestByTool, now);
    return { publishedScheduled, called: 0 };
  }

  const client = new StreamableHttpMcpClient(env.HQT_MCP_URL);
  const snapshotsToInsert: SnapshotInsert[] = [];
  const logsToInsert: CallLogInsert[] = [];
  const toolStateUpdates: Array<Partial<McpToolRow> & { name: string }> = [];

  try {
    for (const tool of dueTools) {
      const params = tool.params ?? {};
      const paramsHash = await sha256Hex(stableStringify(params));
      const started = Date.now();

      try {
        const result = await client.callTool(tool.name, params);
        const latencyMs = Date.now() - started;

        if (result.isError) {
          const errMsg = extractTextPayload(result) || "MCP trả về isError: true";
          logsToInsert.push({
            tool_name: tool.name,
            params_hash: paramsHash,
            latency_ms: latencyMs,
            status: "error",
            error: errMsg.slice(0, 500),
          });
          toolStateUpdates.push(await computeFailureState(env, tool, errMsg, now));
          continue;
        }

        const extracted = normalizeMcpPayload(result);

        // Kiểm tra outputSchema nếu có; sai thì giữ snapshot cũ
        if (tool.output_schema && !validateAgainstOutputSchema(extracted.data, tool.output_schema)) {
          const errMsg = "Dữ liệu trả về không khớp outputSchema; giữ nguyên snapshot cũ.";
          logsToInsert.push({
            tool_name: tool.name,
            params_hash: paramsHash,
            latency_ms: latencyMs,
            status: "schema_error",
            error: errMsg,
          });
          toolStateUpdates.push(await computeFailureState(env, tool, errMsg, now));
          continue;
        }

        snapshotsToInsert.push({
          tool_name: tool.name,
          params_hash: paramsHash,
          payload: extracted,
          fetched_at: nowIso,
          ok: true,
        });
        logsToInsert.push({
          tool_name: tool.name,
          params_hash: paramsHash,
          latency_ms: latencyMs,
          status: "ok",
          error: null,
        });
        toolStateUpdates.push({
          name: tool.name,
          consecutive_failures: 0,
          first_failure_at: null,
          circuit_open_until: null,
          last_error: null,
          last_synced_at: nowIso,
        });

        // Nếu tool thuộc nhóm importer => tạo bài nháp `review` chờ biên tập duyệt
        if (tool.usage === "importer") {
          await importSnapshotToReviewDraft(db, tool, extracted, paramsHash, nowIso);
        }
      } catch (err) {
        const latencyMs = Date.now() - started;
        const isTimeout = err instanceof McpTimeoutError;
        const errMsg = (err as Error).message.slice(0, 500);

        logsToInsert.push({
          tool_name: tool.name,
          params_hash: paramsHash,
          latency_ms: latencyMs,
          status: isTimeout ? "timeout" : "error",
          error: errMsg,
        });
        toolStateUpdates.push(await computeFailureState(env, tool, errMsg, now));
      }
    }
  } finally {
    await client.close();
  }

  // Ghi hàng loạt (batch) để tiết kiệm subrequest
  await Promise.all([
    db.insertSnapshotsBatch(snapshotsToInsert),
    db.insertCallLogsBatch(logsToInsert),
    db.upsertTools(toolStateUpdates),
  ]);

  await checkStaleSnapshots(env, tools, latestByTool, now);

  return {
    publishedScheduled,
    called: dueTools.length,
    snapshotsSaved: snapshotsToInsert.length,
    errors: logsToInsert.filter((l) => l.status !== "ok").length,
  };
}

async function runDailyCleanup(env: Env) {
  const db = new SupabaseAdminClient(env);
  return db.rpc("cleanup_old_mcp_data");
}

async function computeFailureState(
  env: Env,
  tool: McpToolRow,
  errMsg: string,
  nowMs: number
): Promise<Partial<McpToolRow> & { name: string }> {
  const firstFailMs = tool.first_failure_at ? Date.parse(tool.first_failure_at) : nowMs;
  const failures = (tool.consecutive_failures ?? 0) + 1;
  const elapsed = nowMs - firstFailMs;

  if (elapsed >= CIRCUIT_FAIL_WINDOW_MS) {
    const openUntil = new Date(nowMs + CIRCUIT_OPEN_DURATION_MS).toISOString();
    await sendAlert(
      env,
      `Ngắt tạm tool ${tool.name} trong 15 phút`,
      `Tool lỗi liên tục quá 5 phút (${failures} lần). Lỗi gần nhất: ${errMsg}`
    );
    return {
      name: tool.name,
      consecutive_failures: failures,
      first_failure_at: new Date(firstFailMs).toISOString(),
      circuit_open_until: openUntil,
      last_error: errMsg,
    };
  }

  return {
    name: tool.name,
    consecutive_failures: failures,
    first_failure_at: new Date(firstFailMs).toISOString(),
    last_error: errMsg,
  };
}

async function checkStaleSnapshots(
  env: Env,
  tools: McpToolRow[],
  latestByTool: Map<string, number>,
  nowMs: number
): Promise<void> {
  const staleNames = tools
    .filter((t) => t.enabled && t.usage === "widget")
    .filter((t) => {
      const ts = latestByTool.get(t.name);
      return ts !== undefined && nowMs - ts > STALE_SNAPSHOT_MS;
    })
    .map((t) => t.name);

  if (staleNames.length > 0) {
    await sendAlert(
      env,
      "Snapshot dữ liệu thị trường cũ hơn 30 phút",
      `Các tool widget quá hạn cập nhật >30 phút: ${staleNames.join(", ")}`
    );
  }
}

function normalizeMcpPayload(result: McpCallResult): { kind: "structured" | "text"; data: unknown } {
  // Ưu tiên structuredContent theo spec; chỉ có content text thì lưu nguyên văn
  if (result.structuredContent !== undefined && result.structuredContent !== null) {
    return { kind: "structured", data: result.structuredContent };
  }
  return { kind: "text", data: extractTextPayload(result) };
}

function extractTextPayload(result: McpCallResult): string {
  if (!Array.isArray(result.content)) return "";
  return result.content
    .filter((item) => item.type === "text" && typeof item.text === "string")
    .map((item) => item.text as string)
    .join("\n\n")
    .trim();
}

/**
 * Kiểm tra cấu trúc outputSchema gọn nhẹ (type & required keys) để bảo đảm hiệu năng Workers Free.
 */
function validateAgainstOutputSchema(data: unknown, schema: Record<string, unknown>): boolean {
  const expectedType = schema.type;
  if (expectedType === "object") {
    if (typeof data !== "object" || data === null || Array.isArray(data)) return false;
    const required = schema.required;
    if (Array.isArray(required)) {
      for (const key of required) {
        if (typeof key === "string" && !(key in (data as Record<string, unknown>))) {
          return false;
        }
      }
    }
  } else if (expectedType === "array") {
    if (!Array.isArray(data)) return false;
  } else if (expectedType === "string") {
    if (typeof data !== "string") return false;
  }
  return true;
}

async function importSnapshotToReviewDraft(
  db: SupabaseAdminClient,
  tool: McpToolRow,
  extracted: { kind: "structured" | "text"; data: unknown },
  paramsHash: string,
  nowIso: string
): Promise<void> {
  const dayKey = nowIso.slice(0, 10);
  const sourceRef = `${tool.name}:${paramsHash.slice(0, 10)}:${dayKey}`;
  const rawText =
    extracted.kind === "text"
      ? String(extracted.data)
      : JSON.stringify(extracted.data, null, 2);

  const obj =
    extracted.kind === "structured" && typeof extracted.data === "object" && extracted.data !== null
      ? (extracted.data as Record<string, unknown>)
      : null;

  const title =
    (typeof obj?.title === "string" && obj.title.trim()) ||
    `[Chờ duyệt MCP] Bản tin tổng hợp từ ${tool.name} ngày ${dayKey}`;
  const sapo =
    (typeof obj?.summary === "string" && obj.summary.trim()) ||
    `Bản nháp nhập tự động từ nguồn MCP Hội Quán (${tool.name}), cần biên tập viên rà soát số liệu trước khi xuất bản.`;

  const paragraphs = rawText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 20)
    .map((text) => ({ type: "paragraph", text }));

  await db.createReviewDraftFromImport({
    slug: `mcp-${tool.name.replace(/[^a-z0-9]+/gi, "-")}-${dayKey}-${paramsHash.slice(0, 6)}`.toLowerCase(),
    title,
    sapo,
    body: paragraphs.length > 0 ? paragraphs : [{ type: "paragraph", text: rawText }],
    sourceRef,
  });
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
