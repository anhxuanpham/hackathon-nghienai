#!/usr/bin/env node
/**
 * P0 Discovery CLI — Kiểm tra kết nối và liệt kê tool từ MCP Server của Hội Quán Trading.
 *
 * Cách chạy:
 *   HQT_MCP_URL="https://hoiquantrading.com/mcp/<token>" npx tsx scripts/mcp-discover.ts
 *   # hoặc dùng Bun:
 *   HQT_MCP_URL="https://hoiquantrading.com/mcp/<token>" bun scripts/mcp-discover.ts
 *   # Gọi thử 1 tool cụ thể:
 *   HQT_MCP_URL="..." bun scripts/mcp-discover.ts --call get_market_overview --args '{"group":"all"}'
 *
 * Bảo mật: KHÔNG bao giờ in URL đầy đủ chứa token ra màn hình hoặc lưu vào git.
 */

import { createHash } from "node:crypto";

const endpoint = process.env.HQT_MCP_URL;
if (!endpoint) {
  console.error("Lỗi: Cần đặt biến môi trường HQT_MCP_URL trước khi chạy discovery.");
  console.error('Ví dụ: HQT_MCP_URL="https://hoiquantrading.com/mcp/<token>" bun scripts/mcp-discover.ts');
  process.exit(1);
}

function redactUrl(raw: string): string {
  try {
    const u = new URL(raw);
    const parts = u.pathname.split("/").filter(Boolean);
    if (parts.length > 0) parts[parts.length - 1] = `${parts[parts.length - 1].slice(0, 4)}***`;
    return `${u.origin}/${parts.join("/")}`;
  } catch {
    return "[invalid-url]";
  }
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

function sha256(str: string): string {
  return createHash("sha256").update(str).digest("hex");
}

function parseSseOrJson(contentType: string, text: string): Record<string, unknown> {
  if (!contentType.includes("text/event-stream")) {
    return JSON.parse(text) as Record<string, unknown>;
  }
  const blocks = text.split(/\r?\n\r?\n/);
  for (let i = blocks.length - 1; i >= 0; i--) {
    const dataLines = blocks[i]
      .split(/\r?\n/)
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trimStart());
    if (dataLines.length > 0) {
      const joined = dataLines.join("\n").trim();
      if (joined && joined !== "[DONE]") {
        return JSON.parse(joined) as Record<string, unknown>;
      }
    }
  }
  throw new Error("Không phân tích được phản hồi SSE từ MCP server.");
}

async function rpc(
  method: string,
  params: Record<string, unknown>,
  sessionId: string | null,
  id?: number
): Promise<{ json: Record<string, unknown> | null; sessionId: string | null }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;

  const payload = id !== undefined ? { jsonrpc: "2.0", id, method, params } : { jsonrpc: "2.0", method, params };
  const res = await fetch(endpoint!, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  const nextSession = res.headers.get("Mcp-Session-Id") ?? sessionId;

  if (res.status === 401) {
    console.error("Server trả 401 Unauthorized. WWW-Authenticate:", res.headers.get("WWW-Authenticate"));
    process.exit(2);
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 400)}`);
  }
  if (id === undefined || res.status === 202 || res.status === 204) {
    return { json: null, sessionId: nextSession };
  }
  const text = await res.text();
  return {
    json: parseSseOrJson(res.headers.get("content-type") ?? "", text),
    sessionId: nextSession,
  };
}

async function main() {
  console.log(`Đang kết nối Streamable HTTP tới ${redactUrl(endpoint!)} ...`);

  const init = await rpc(
    "initialize",
    {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "hqt-p0-discovery", version: "1.0.0" },
    },
    null,
    1
  );
  const sessionId = init.sessionId;
  console.log("Initialize thành công. Session:", sessionId ? `${sessionId.slice(0, 8)}...` : "(stateless)");
  console.log("Server info:", JSON.stringify((init.json as { result?: unknown })?.result ?? {}, null, 2));

  await rpc("notifications/initialized", {}, sessionId);

  const listed = await rpc("tools/list", {}, sessionId, 2);
  const tools = ((listed.json as { result?: { tools?: Array<Record<string, unknown>> } })?.result?.tools ?? []);

  console.log(`\nTìm thấy ${tools.length} tool trên MCP Hội Quán:\n`);
  for (const t of tools) {
    const hash = sha256(
      stableStringify({
        inputSchema: t.inputSchema ?? {},
        outputSchema: t.outputSchema ?? null,
      })
    );
    console.log(`- ${String(t.name)}`);
    console.log(`  Mô tả: ${String(t.description ?? "(không có)")}`);
    console.log(`  Schema hash: ${hash.slice(0, 16)}...`);
    console.log(`  Input schema: ${JSON.stringify(t.inputSchema ?? {})}`);
    if (t.outputSchema) {
      console.log(`  Output schema: ${JSON.stringify(t.outputSchema)}`);
    }
  }

  // Hỗ trợ gọi thử tool qua --call <name> --args '<json>'
  const callIdx = process.argv.indexOf("--call");
  if (callIdx !== -1 && process.argv[callIdx + 1]) {
    const toolName = process.argv[callIdx + 1];
    const argsIdx = process.argv.indexOf("--args");
    const toolArgs = argsIdx !== -1 && process.argv[argsIdx + 1] ? JSON.parse(process.argv[argsIdx + 1]) : {};
    console.log(`\nGọi thử tool "${toolName}" với tham số ${JSON.stringify(toolArgs)} ...`);
    const called = await rpc("tools/call", { name: toolName, arguments: toolArgs }, sessionId, 3);
    console.log(JSON.stringify(called.json, null, 2));
  }

  if (sessionId) {
    await fetch(endpoint!, { method: "DELETE", headers: { "Mcp-Session-Id": sessionId } }).catch(() => {});
  }
}

main().catch((err) => {
  console.error("Discovery thất bại:", err instanceof Error ? err.message : err);
  process.exit(1);
});
