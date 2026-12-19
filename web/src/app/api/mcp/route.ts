import { NextResponse } from "next/server";
import { articleToMarkdown, formatExactDateTime } from "@/lib/format";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  getPublishedArticleBySlug,
  listCategories,
  listPublishedArticles,
  searchPublishedArticles,
  verifyMcpApiKey,
} from "@/lib/repository";

const PROTOCOL_VERSION = "2025-03-26";

const MCP_TOOLS = [
  {
    name: "list_latest",
    description: "Lấy danh sách các bài viết mới xuất bản trên Hội Quán Trading.",
    inputSchema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          description: "Slug chuyên mục (tùy chọn), ví dụ: nong-san, nang-luong, kim-loai",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          default: 10,
          description: "Số bài tối đa (mặc định 10, tối đa 50)",
        },
      },
    },
  },
  {
    name: "search_articles",
    description:
      "Tìm kiếm bài viết tiếng Việt có dấu hoặc không dấu theo từ khóa, chuyên mục và khoảng thời gian.",
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string", description: "Từ khóa tìm kiếm (có hoặc không dấu)" },
        category: { type: "string", description: "Slug chuyên mục (tùy chọn)" },
        from: { type: "string", description: "Thời điểm bắt đầu (ISO-8601, tùy chọn)" },
        to: { type: "string", description: "Thời điểm kết thúc (ISO-8601, tùy chọn)" },
        limit: { type: "integer", minimum: 1, maximum: 50, default: 10 },
      },
    },
  },
  {
    name: "get_article",
    description: "Đọc toàn văn một bài viết đã xuất bản dưới dạng Markdown kèm metadata.",
    inputSchema: {
      type: "object",
      required: ["slug"],
      properties: {
        slug: { type: "string", description: "Slug của bài viết" },
      },
    },
  },
  {
    name: "list_categories",
    description: "Liệt kê tất cả chuyên mục hiện có trên Hội Quán Trading.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
];

function jsonRpcError(id: unknown, code: number, message: string, httpStatus = 200) {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id: id ?? null,
      error: { code, message },
    },
    { status: httpStatus }
  );
}

/**
 * Chuẩn Streamable HTTP: GET không phải SSE trả về 406 theo spec MCP
 */
export async function GET() {
  return jsonRpcError(
    null,
    -32000,
    "Not Acceptable: Client must POST JSON-RPC 2.0 to /api/mcp with Authorization: Bearer <API_KEY>",
    406
  );
}

/**
 * P4 — MCP Server của site (/api/mcp):
 * - Streamable HTTP, stateless, chỉ đọc (chỉ trả bài đã published)
 * - Xác thực Authorization: Bearer <api-key> (lưu SHA-256 hash, thu hồi được)
 * - Giới hạn tốc độ 60 request/phút mỗi key
 */
export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return jsonRpcError(
      null,
      -32001,
      "Unauthorized: Thiếu header Authorization: Bearer <API_KEY>",
      401
    );
  }

  const keyRecord = await verifyMcpApiKey(match[1].trim());
  if (!keyRecord) {
    return jsonRpcError(
      null,
      -32001,
      "Unauthorized: API key không hợp lệ hoặc đã bị thu hồi",
      401
    );
  }

  const rl = checkRateLimit(`mcp:${keyRecord.id}`, keyRecord.rate_limit);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32002,
          message: `Rate limit exceeded (${keyRecord.rate_limit} req/phút). Thử lại sau ${rl.resetInSeconds} giây.`,
        },
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.resetInSeconds) },
      }
    );
  }

  let body: { jsonrpc?: string; id?: unknown; method?: string; params?: Record<string, unknown> };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonRpcError(null, -32700, "Parse error: JSON không hợp lệ", 400);
  }

  const { id, method, params = {} } = body;
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

  // Notification (không có id)
  if (method === "notifications/initialized") {
    return new NextResponse(null, { status: 202 });
  }

  if (method === "ping") {
    return NextResponse.json({ jsonrpc: "2.0", id: id ?? null, result: {} });
  }

  if (method === "initialize") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id: id ?? null,
      result: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false },
        },
        serverInfo: {
          name: "hoiquan-trading-news-mcp",
          version: "1.0.0",
        },
      },
    });
  }

  if (method === "tools/list") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id: id ?? null,
      result: { tools: MCP_TOOLS },
    });
  }

  if (method === "resources/list") {
    const { items } = await listPublishedArticles({ limit: 20 });
    return NextResponse.json({
      jsonrpc: "2.0",
      id: id ?? null,
      result: {
        resources: items.map((a) => ({
          uri: `article://${a.slug}`,
          name: a.title,
          description: a.sapo,
          mimeType: "text/markdown",
        })),
      },
    });
  }

  if (method === "resources/read") {
    const uri = typeof params.uri === "string" ? params.uri : "";
    if (!uri.startsWith("article://")) {
      return jsonRpcError(id, -32602, "URI không hợp lệ; hỗ trợ định dạng article://{slug}");
    }
    const slug = uri.slice("article://".length).trim();
    const article = await getPublishedArticleBySlug(slug);
    if (!article) {
      return jsonRpcError(id, -32004, `Không tìm thấy bài viết đã xuất bản với slug: ${slug}`);
    }
    return NextResponse.json({
      jsonrpc: "2.0",
      id: id ?? null,
      result: {
        contents: [
          {
            uri,
            mimeType: "text/markdown",
            text: articleToMarkdown(article, siteUrl),
          },
        ],
      },
    });
  }

  if (method === "tools/call") {
    const toolName = typeof params.name === "string" ? params.name : "";
    const args =
      typeof params.arguments === "object" && params.arguments !== null
        ? (params.arguments as Record<string, unknown>)
        : {};

    if (toolName === "list_categories") {
      const categories = await listCategories();
      const structured = {
        categories: categories.map((c) => ({
          slug: c.slug,
          name: c.name,
          description: c.description,
          url: `${siteUrl}/${c.slug}`,
        })),
      };
      return NextResponse.json({
        jsonrpc: "2.0",
        id: id ?? null,
        result: {
          structuredContent: structured,
          content: [{ type: "text", text: JSON.stringify(structured, null, 2) }],
        },
      });
    }

    if (toolName === "list_latest") {
      const category = typeof args.category === "string" ? args.category.trim() : undefined;
      const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 50);
      const { items } = await listPublishedArticles({ categorySlug: category || undefined, limit });
      const structured = {
        articles: items.map((a) => ({
          slug: a.slug,
          title: a.title,
          sapo: a.sapo,
          category: a.category.name,
          category_slug: a.category.slug,
          author: a.author.name,
          published_at: a.published_at,
          published_at_vn: formatExactDateTime(a.published_at),
          url: `${siteUrl}/${a.category.slug}/${a.slug}`,
        })),
      };
      return NextResponse.json({
        jsonrpc: "2.0",
        id: id ?? null,
        result: {
          structuredContent: structured,
          content: [{ type: "text", text: JSON.stringify(structured, null, 2) }],
        },
      });
    }

    if (toolName === "search_articles") {
      const query = typeof args.query === "string" ? args.query.trim() : "";
      if (!query) {
        return jsonRpcError(id, -32602, "Thiếu tham số bắt buộc: query");
      }
      const category = typeof args.category === "string" ? args.category.trim() : undefined;
      const from = typeof args.from === "string" ? args.from : undefined;
      const to = typeof args.to === "string" ? args.to : undefined;
      const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 50);

      const results = await searchPublishedArticles({
        query,
        categorySlug: category || undefined,
        fromIso: from,
        toIso: to,
        limit,
      });

      const structured = {
        query,
        count: results.length,
        articles: results.map((a) => ({
          slug: a.slug,
          title: a.title,
          sapo: a.sapo,
          category: a.category.name,
          published_at: a.published_at,
          url: `${siteUrl}/${a.category.slug}/${a.slug}`,
        })),
      };
      return NextResponse.json({
        jsonrpc: "2.0",
        id: id ?? null,
        result: {
          structuredContent: structured,
          content: [{ type: "text", text: JSON.stringify(structured, null, 2) }],
        },
      });
    }

    if (toolName === "get_article") {
      const slug = typeof args.slug === "string" ? args.slug.trim() : "";
      if (!slug) {
        return jsonRpcError(id, -32602, "Thiếu tham số bắt buộc: slug");
      }
      const article = await getPublishedArticleBySlug(slug);
      if (!article) {
        return NextResponse.json({
          jsonrpc: "2.0",
          id: id ?? null,
          result: {
            isError: true,
            content: [{ type: "text", text: `Không tìm thấy bài viết đã xuất bản: ${slug}` }],
          },
        });
      }

      const markdown = articleToMarkdown(article, siteUrl);
      const structured = {
        slug: article.slug,
        title: article.title,
        sapo: article.sapo,
        category: article.category.name,
        author: article.author.name,
        published_at: article.published_at,
        updated_at: article.updated_at,
        tags: article.tags.map((t) => t.name),
        url: `${siteUrl}/${article.category.slug}/${article.slug}`,
        markdown,
      };
      return NextResponse.json({
        jsonrpc: "2.0",
        id: id ?? null,
        result: {
          structuredContent: structured,
          content: [{ type: "text", text: markdown }],
        },
      });
    }

    return jsonRpcError(id, -32601, `Tool không tồn tại: ${toolName}`);
  }

  return jsonRpcError(id, -32601, `Method không được hỗ trợ: ${String(method)}`);
}
