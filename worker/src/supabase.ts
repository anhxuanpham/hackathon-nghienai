import type { CallLogInsert, Env, McpToolRow, SnapshotInsert } from "./types";

/**
 * PostgREST client gọn nhẹ cho Supabase Service Role (chỉ dùng trong Cloudflare Worker).
 * Gộp bản ghi vào từng batch POST/UPSERT để nằm gọn dưới giới hạn 50 subrequest/lần chạy của gói Free.
 */
export class SupabaseAdminClient {
  private readonly baseUrl: string;
  private readonly serviceKey: string;

  constructor(env: Env) {
    this.baseUrl = env.SUPABASE_URL.replace(/\/$/, "");
    this.serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    return {
      apikey: this.serviceKey,
      Authorization: `Bearer ${this.serviceKey}`,
      "Content-Type": "application/json",
      ...extra,
    };
  }

  async getAllTools(): Promise<McpToolRow[]> {
    const res = await fetch(`${this.baseUrl}/rest/v1/mcp_tools?select=*`, {
      headers: this.headers(),
    });
    if (!res.ok) {
      throw new Error(`Supabase getAllTools HTTP ${res.status}: ${await res.text()}`);
    }
    return (await res.json()) as McpToolRow[];
  }

  async upsertTools(rows: Array<Partial<McpToolRow> & { name: string }>): Promise<void> {
    if (rows.length === 0) return;
    const res = await fetch(`${this.baseUrl}/rest/v1/mcp_tools?on_conflict=name`, {
      method: "POST",
      headers: this.headers({
        Prefer: "resolution=merge-duplicates,return=minimal",
      }),
      body: JSON.stringify(rows),
    });
    if (!res.ok) {
      throw new Error(`Supabase upsertTools HTTP ${res.status}: ${await res.text()}`);
    }
  }

  async insertSnapshotsBatch(rows: SnapshotInsert[]): Promise<void> {
    if (rows.length === 0) return;
    const res = await fetch(`${this.baseUrl}/rest/v1/mcp_snapshots`, {
      method: "POST",
      headers: this.headers({ Prefer: "return=minimal" }),
      body: JSON.stringify(rows),
    });
    if (!res.ok) {
      throw new Error(`Supabase insertSnapshotsBatch HTTP ${res.status}: ${await res.text()}`);
    }
  }

  async insertCallLogsBatch(rows: CallLogInsert[]): Promise<void> {
    if (rows.length === 0) return;
    const res = await fetch(`${this.baseUrl}/rest/v1/mcp_call_logs`, {
      method: "POST",
      headers: this.headers({ Prefer: "return=minimal" }),
      body: JSON.stringify(rows),
    });
    if (!res.ok) {
      throw new Error(`Supabase insertCallLogsBatch HTTP ${res.status}: ${await res.text()}`);
    }
  }

  async getLatestSnapshots(): Promise<Array<{ tool_name: string; fetched_at: string }>> {
    const res = await fetch(
      `${this.baseUrl}/rest/v1/mcp_latest_snapshots?select=tool_name,fetched_at`,
      { headers: this.headers() }
    );
    if (!res.ok) return [];
    return (await res.json()) as Array<{ tool_name: string; fetched_at: string }>;
  }

  async createReviewDraftFromImport(input: {
    slug: string;
    title: string;
    sapo: string;
    body: unknown[];
    sourceRef: string;
  }): Promise<void> {
    // Kiểm tra xem source_ref đã tồn tại chưa để tránh tạo trùng
    const check = await fetch(
      `${this.baseUrl}/rest/v1/articles?source_ref=eq.${encodeURIComponent(input.sourceRef)}&select=id&limit=1`,
      { headers: this.headers() }
    );
    if (check.ok) {
      const existing = (await check.json()) as Array<{ id: string }>;
      if (existing.length > 0) return;
    }

    // Lấy category mặc định ('thi-truong-tin') và author mặc định ('ban-bien-tap-hqt')
    const [catRes, authorRes] = await Promise.all([
      fetch(`${this.baseUrl}/rest/v1/categories?select=id&order=sort_order.asc&limit=1`, {
        headers: this.headers(),
      }),
      fetch(`${this.baseUrl}/rest/v1/authors?select=id&order=created_at.asc&limit=1`, {
        headers: this.headers(),
      }),
    ]);

    const cats = catRes.ok ? ((await catRes.json()) as Array<{ id: string }>) : [];
    const authors = authorRes.ok ? ((await authorRes.json()) as Array<{ id: string }>) : [];
    if (cats.length === 0 || authors.length === 0) return;

    // Nội dung từ MCP LUÔN ở trạng thái `review` chờ biên tập duyệt, KHÔNG tự đăng
    const res = await fetch(`${this.baseUrl}/rest/v1/articles`, {
      method: "POST",
      headers: this.headers({ Prefer: "return=minimal" }),
      body: JSON.stringify({
        slug: input.slug,
        title: input.title,
        sapo: input.sapo,
        body: input.body,
        category_id: cats[0].id,
        author_id: authors[0].id,
        status: "review",
        source: "mcp_import",
        source_ref: input.sourceRef,
      }),
    });
    if (!res.ok) {
      throw new Error(`Supabase createReviewDraft HTTP ${res.status}: ${await res.text()}`);
    }
  }

  async rpc<T = unknown>(name: string, payload: Record<string, unknown> = {}): Promise<T> {
    const res = await fetch(`${this.baseUrl}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(`Supabase RPC ${name} HTTP ${res.status}: ${await res.text()}`);
    }
    return (await res.json()) as T;
  }
}
