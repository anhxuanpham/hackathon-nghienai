import type { McpCallResult, McpRemoteTool } from "./types";

const PROTOCOL_VERSION = "2025-03-26";
const TIMEOUT_MS = 10_000;
const RETRY_DELAYS_MS = [1_000, 4_000, 16_000];

export class McpOAuthRequiredError extends Error {
  readonly wwwAuthenticate: string | null;
  constructor(message: string, wwwAuthenticate: string | null) {
    super(message);
    this.name = "McpOAuthRequiredError";
    this.wwwAuthenticate = wwwAuthenticate;
  }
}

export class McpTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "McpTimeoutError";
  }
}

/** Ẩn token cuối URL khi ghi log hoặc cảnh báo */
export function redactEndpoint(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const segments = u.pathname.split("/").filter(Boolean);
    if (segments.length > 0) {
      const last = segments[segments.length - 1];
      if (last.length >= 8) {
        segments[segments.length - 1] = `${last.slice(0, 4)}***`;
      }
    }
    return `${u.origin}/${segments.join("/")}`;
  } catch {
    return "[redacted-mcp-url]";
  }
}

/**
 * MCP Streamable HTTP Client tối ưu cho Cloudflare Workers Free (giới hạn 10ms CPU / 3MB).
 * Hỗ trợ đầy đủ vòng đời spec MCP:
 *   initialize -> notifications/initialized -> tools/list -> tools/call -> DELETE session
 * Tự xử lý Mcp-Session-Id, phục hồi phiên khi nhận HTTP 404, parse cả JSON và text/event-stream,
 * phát hiện 401 OAuth, timeout 10s và retry 3 lần (1s, 4s, 16s).
 */
export class StreamableHttpMcpClient {
  private readonly endpointUrl: string;
  private sessionId: string | null = null;
  private reqCounter = 1;
  private initialized = false;

  constructor(endpointUrl: string) {
    this.endpointUrl = endpointUrl;
  }

  async initialize(): Promise<void> {
    const res = await this.sendJsonRpc(
      "initialize",
      {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: {
          name: "hoiquan-news-worker",
          version: "1.0.0",
        },
      },
      false
    );
    if (!res) {
      throw new Error("MCP initialize không trả về kết quả hợp lệ.");
    }
    this.initialized = true;
    // Gửi notification initialized (không cần id)
    await this.sendNotification("notifications/initialized", {});
  }

  async listTools(): Promise<McpRemoteTool[]> {
    await this.ensureInitialized();
    const result = (await this.sendJsonRpc("tools/list", {}, true)) as {
      tools?: McpRemoteTool[];
    };
    return Array.isArray(result?.tools) ? result.tools : [];
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<McpCallResult> {
    await this.ensureInitialized();
    const result = (await this.sendJsonRpc(
      "tools/call",
      { name, arguments: args },
      true
    )) as McpCallResult;
    return result ?? {};
  }

  async close(): Promise<void> {
    if (!this.sessionId) return;
    try {
      await fetch(this.endpointUrl, {
        method: "DELETE",
        headers: {
          "Mcp-Session-Id": this.sessionId,
        },
      });
    } catch {
      // Bỏ qua lỗi khi đóng phiên
    } finally {
      this.sessionId = null;
      this.initialized = false;
    }
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initialized) {
      await this.initialize();
    }
  }

  private async sendNotification(method: string, params: Record<string, unknown>): Promise<void> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (this.sessionId) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      await fetch(this.endpointUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({ jsonrpc: "2.0", method, params }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async sendJsonRpc(
    method: string,
    params: Record<string, unknown>,
    allowSessionReset: boolean
  ): Promise<unknown> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        return await this.executeOnce(method, params, allowSessionReset);
      } catch (err) {
        lastError = err;
        // Không retry khi cần OAuth
        if (err instanceof McpOAuthRequiredError) {
          throw err;
        }
        if (attempt < RETRY_DELAYS_MS.length) {
          await sleep(RETRY_DELAYS_MS[attempt]);
        }
      }
    }
    throw lastError;
  }

  private async executeOnce(
    method: string,
    params: Record<string, unknown>,
    allowSessionReset: boolean
  ): Promise<unknown> {
    const id = this.reqCounter++;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (this.sessionId) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(this.endpointUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          jsonrpc: "2.0",
          id,
          method,
          params,
        }),
        signal: controller.signal,
      });
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        throw new McpTimeoutError(`Hết thời gian chờ (${TIMEOUT_MS}ms) khi gọi ${method}`);
      }
      throw new Error(`Lỗi mạng khi gọi MCP (${redactEndpoint(this.endpointUrl)}): ${(err as Error).message}`);
    } finally {
      clearTimeout(timer);
    }

    // Lưu Mcp-Session-Id nếu server trả về
    const returnedSession = response.headers.get("Mcp-Session-Id") ?? response.headers.get("mcp-session-id");
    if (returnedSession) {
      this.sessionId = returnedSession;
    }

    // HTTP 404 => phiên hết hạn, khởi tạo lại phiên mới theo spec MCP Streamable HTTP
    if (response.status === 404 && allowSessionReset) {
      this.sessionId = null;
      this.initialized = false;
      await this.initialize();
      return this.executeOnce(method, params, false);
    }

    // HTTP 401 => phát hiện yêu cầu OAuth
    if (response.status === 401) {
      const wwwAuth = response.headers.get("WWW-Authenticate");
      throw new McpOAuthRequiredError(
        `MCP trả về 401 Unauthorized — cần luồng OAuth hoặc cấp lại token (${redactEndpoint(this.endpointUrl)})`,
        wwwAuth
      );
    }

    if (!response.ok) {
      const bodyText = (await response.text()).slice(0, 300);
      throw new Error(`MCP HTTP ${response.status}: ${bodyText}`);
    }

    const contentType = response.headers.get("content-type") ?? "";
    const parsed = contentType.includes("text/event-stream")
      ? parseSseJsonRpc(await response.text(), id)
      : ((await response.json()) as JsonRpcResponse);

    if (!parsed) {
      throw new Error(`Không tìm thấy JSON-RPC response hợp lệ cho ${method}`);
    }
    if (parsed.error) {
      throw new Error(`MCP JSON-RPC error ${parsed.error.code}: ${parsed.error.message}`);
    }
    return parsed.result;
  }
}

interface JsonRpcResponse {
  jsonrpc?: string;
  id?: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

function parseSseJsonRpc(raw: string, expectedId: number): JsonRpcResponse | null {
  const lines = raw.split(/\r?\n/);
  let fallback: JsonRpcResponse | null = null;
  let dataBuffer: string[] = [];

  const flush = (): JsonRpcResponse | null => {
    if (dataBuffer.length === 0) return null;
    const joined = dataBuffer.join("\n").trim();
    dataBuffer = [];
    if (!joined || joined === "[DONE]") return null;
    try {
      const msg = JSON.parse(joined) as JsonRpcResponse;
      fallback = msg;
      if (msg.id === expectedId) return msg;
    } catch {
      // Bỏ qua sự kiện SSE không phải JSON
    }
    return null;
  };

  for (const line of lines) {
    if (line.startsWith("data:")) {
      dataBuffer.push(line.slice(5).trimStart());
    } else if (line.trim() === "") {
      const matched = flush();
      if (matched) return matched;
    }
  }
  const tail = flush();
  return tail ?? fallback;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
