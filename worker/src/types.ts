export interface Env {
  HQT_MCP_URL: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  WORKER_TRIGGER_SECRET?: string;
  ALERT_TELEGRAM_BOT_TOKEN?: string;
  ALERT_TELEGRAM_CHAT_ID?: string;
  ALERT_WEBHOOK_URL?: string;
}

export interface McpToolRow {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
  output_schema: Record<string, unknown> | null;
  schema_hash: string;
  enabled: boolean;
  usage: "widget" | "importer" | "embed";
  schedule_minutes: number;
  params: Record<string, unknown>;
  consecutive_failures: number;
  first_failure_at: string | null;
  circuit_open_until: string | null;
  last_error: string | null;
  last_synced_at: string | null;
}

export interface McpRemoteTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
}

export interface McpCallResult {
  structuredContent?: unknown;
  content?: Array<{ type: string; text?: string; [key: string]: unknown }>;
  isError?: boolean;
}

export interface SnapshotInsert {
  tool_name: string;
  params_hash: string;
  payload: unknown;
  fetched_at: string;
  ok: boolean;
}

export interface CallLogInsert {
  tool_name: string;
  params_hash: string;
  latency_ms: number;
  status: "ok" | "error" | "timeout" | "schema_error" | "circuit_open";
  error: string | null;
}
