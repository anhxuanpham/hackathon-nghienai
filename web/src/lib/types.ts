export type ArticleStatus = "draft" | "review" | "scheduled" | "published" | "archived";
export type ArticleSource = "editor" | "mcp_import";
export type AuthorRole = "author" | "editor" | "admin";
export type McpToolUsage = "widget" | "importer" | "embed";

export type ArticleBlock =
  | { type: "paragraph"; text: string }
  | { type: "heading"; level: 2 | 3; text: string }
  | { type: "quote"; text: string; attribution?: string }
  | { type: "list"; ordered?: boolean; items: string[] }
  | {
      type: "table";
      caption?: string;
      headers: string[];
      rows: string[][];
    }
  | {
      type: "image";
      mediaId?: string;
      url: string;
      alt: string;
      caption: string;
      credit: string;
    }
  | {
      type: "mcp_embed";
      toolName: string;
      params: Record<string, unknown>;
      title?: string;
    };

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
}

export interface Tag {
  id: string;
  slug: string;
  name: string;
}

export interface Media {
  id: string;
  url: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
  credit: string;
  created_at: string;
}

export interface Author {
  id: string;
  slug: string;
  name: string;
  title: string;
  bio: string;
  avatar_id: string | null;
  role: AuthorRole;
  user_id?: string | null;
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  sapo: string;
  body: ArticleBlock[];
  cover_id: string | null;
  cover?: Media | null;
  category_id: string;
  category: Category;
  author_id: string;
  author: Author;
  tags: Tag[];
  status: ArticleStatus;
  is_featured: boolean;
  published_at: string | null;
  updated_at: string;
  created_at: string;
  source: ArticleSource;
  source_ref: string | null;
}

export interface McpTool {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
  output_schema: Record<string, unknown> | null;
  schema_hash: string;
  enabled: boolean;
  usage: McpToolUsage;
  schedule_minutes: number;
  params: Record<string, unknown>;
  consecutive_failures: number;
  first_failure_at: string | null;
  circuit_open_until: string | null;
  last_error: string | null;
  last_synced_at: string | null;
}

export interface MarketCommodityQuote {
  symbol: string;
  name: string;
  exchange: string;
  group: "nong-san" | "nang-luong" | "kim-loai" | "nguyen-lieu";
  unit: string;
  price: number;
  change: number;
  changePct: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  contractMonth: string;
}

export interface MxvIndexData {
  value: number;
  change: number;
  changePct: number;
  sessionValueVndBn: number;
  advancers: number;
  decliners: number;
  unchanged: number;
  source: string;
}

export interface McpSnapshotPayload {
  kind: "structured" | "text";
  data: unknown;
}

export interface McpSnapshot {
  id: number;
  tool_name: string;
  params_hash: string;
  payload: McpSnapshotPayload;
  fetched_at: string;
  ok: boolean;
}

export interface McpCallLog {
  id: number;
  tool_name: string;
  params_hash: string;
  latency_ms: number;
  status: "ok" | "error" | "timeout" | "schema_error" | "circuit_open";
  error: string | null;
  created_at: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  key_prefix: string;
  key_hash: string;
  rate_limit: number;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}
