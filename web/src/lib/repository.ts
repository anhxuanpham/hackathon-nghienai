import { randomBytes, randomUUID } from "node:crypto";
import { sha256Hex } from "./auth";
import { getDemoState } from "./demo-store";
import { slugifyVietnamese, viUnaccent } from "./format";
import { getSupabasePublicClient, getSupabaseServiceClient, isSupabaseConfigured } from "./supabase";
import type {
  ApiKeyRecord,
  Article,
  ArticleBlock,
  ArticleStatus,
  Author,
  Category,
  MarketCommodityQuote,
  McpCallLog,
  McpSnapshot,
  McpTool,
  McpToolUsage,
  Media,
  MxvIndexData,
  Tag,
} from "./types";

function isArticleLive(a: Article): boolean {
  if (a.status === "published") return true;
  if (a.status === "scheduled" && a.published_at && Date.parse(a.published_at) <= Date.now()) {
    return true;
  }
  return false;
}

// ============================================================================
// PUBLIC READS (Dùng cho ISR/SSR các trang tin tức & /api/mcp)
// ============================================================================

export async function listCategories(): Promise<Category[]> {
  const sb = getSupabasePublicClient();
  if (sb) {
    const { data, error } = await sb
      .from("categories")
      .select("id, slug, name, description, sort_order")
      .order("sort_order", { ascending: true });
    if (!error && data) return data as Category[];
  }
  return [...getDemoState().categories].sort((a, b) => a.sort_order - b.sort_order);
}

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  const cats = await listCategories();
  return cats.find((c) => c.slug === slug) ?? null;
}

export async function listTags(): Promise<Tag[]> {
  const sb = getSupabasePublicClient();
  if (sb) {
    const { data, error } = await sb.from("tags").select("id, slug, name").order("name");
    if (!error && data) return data as Tag[];
  }
  return [...getDemoState().tags];
}

export async function getTagBySlug(slug: string): Promise<Tag | null> {
  const tags = await listTags();
  return tags.find((t) => t.slug === slug) ?? null;
}

export async function listAuthors(): Promise<Author[]> {
  const sb = getSupabasePublicClient();
  if (sb) {
    const { data, error } = await sb
      .from("authors")
      .select("id, slug, name, title, bio, avatar_id, role")
      .order("created_at", { ascending: true });
    if (!error && data) return data as Author[];
  }
  return [...getDemoState().authors];
}

export async function getAuthorBySlug(slug: string): Promise<Author | null> {
  const authors = await listAuthors();
  return authors.find((a) => a.slug === slug) ?? null;
}

export async function listPublishedArticles(options?: {
  categorySlug?: string;
  tagSlug?: string;
  authorSlug?: string;
  limit?: number;
  offset?: number;
}): Promise<{ items: Article[]; total: number }> {
  const limit = Math.min(Math.max(options?.limit ?? 20, 1), 50);
  const offset = Math.max(options?.offset ?? 0, 0);

  const sb = getSupabasePublicClient();
  if (sb) {
    const { data, error } = await sb
      .from("articles")
      .select(
        `
        id, slug, title, sapo, body, cover_id, category_id, author_id, status, is_featured,
        published_at, updated_at, created_at, source, source_ref,
        category:categories(id, slug, name, description, sort_order),
        author:authors(id, slug, name, title, bio, avatar_id, role),
        cover:media(id, url, width, height, alt, caption, credit, created_at),
        article_tags(tag:tags(id, slug, name))
      `
      )
      .or(`status.eq.published,and(status.eq.scheduled,published_at.lte.${new Date().toISOString()})`)
      .order("published_at", { ascending: false });

    if (!error && data) {
      let mapped = (data as unknown as Array<Record<string, unknown>>).map(mapSupabaseArticle);
      if (options?.categorySlug) {
        mapped = mapped.filter((a) => a.category.slug === options.categorySlug);
      }
      if (options?.tagSlug) {
        mapped = mapped.filter((a) => a.tags.some((t) => t.slug === options.tagSlug));
      }
      if (options?.authorSlug) {
        mapped = mapped.filter((a) => a.author.slug === options.authorSlug);
      }
      return {
        items: mapped.slice(offset, offset + limit),
        total: mapped.length,
      };
    }
  }

  let items = getDemoState()
    .articles.filter(isArticleLive)
    .sort((a, b) => Date.parse(b.published_at ?? b.updated_at) - Date.parse(a.published_at ?? a.updated_at));

  if (options?.categorySlug) {
    items = items.filter((a) => a.category.slug === options.categorySlug);
  }
  if (options?.tagSlug) {
    items = items.filter((a) => a.tags.some((t) => t.slug === options.tagSlug));
  }
  if (options?.authorSlug) {
    items = items.filter((a) => a.author.slug === options.authorSlug);
  }

  return {
    items: items.slice(offset, offset + limit),
    total: items.length,
  };
}

export async function getPublishedArticleBySlug(slug: string): Promise<Article | null> {
  const sb = getSupabasePublicClient();
  if (sb) {
    const { data, error } = await sb
      .from("articles")
      .select(
        `
        id, slug, title, sapo, body, cover_id, category_id, author_id, status, is_featured,
        published_at, updated_at, created_at, source, source_ref,
        category:categories(id, slug, name, description, sort_order),
        author:authors(id, slug, name, title, bio, avatar_id, role),
        cover:media(id, url, width, height, alt, caption, credit, created_at),
        article_tags(tag:tags(id, slug, name))
      `
      )
      .eq("slug", slug)
      .single();

    if (!error && data) {
      const mapped = mapSupabaseArticle(data as unknown as Record<string, unknown>);
      return isArticleLive(mapped) ? mapped : null;
    }
  }

  const found = getDemoState().articles.find((a) => a.slug === slug && isArticleLive(a));
  return found ?? null;
}

/**
 * Tìm kiếm bài viết tiếng Việt có/không dấu, hỗ trợ lọc chuyên mục & khoảng thời gian
 */
export async function searchPublishedArticles(params: {
  query: string;
  categorySlug?: string;
  fromIso?: string;
  toIso?: string;
  limit?: number;
}): Promise<Article[]> {
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 50);
  const { items } = await listPublishedArticles({
    categorySlug: params.categorySlug || undefined,
    limit: 50,
  });

  const normQuery = viUnaccent(params.query.trim());
  const tokens = normQuery.split(/\s+/).filter(Boolean);
  const fromMs = params.fromIso ? Date.parse(params.fromIso) : null;
  const toMs = params.toIso ? Date.parse(params.toIso) : null;

  const scored = items
    .filter((a) => {
      const pubMs = a.published_at ? Date.parse(a.published_at) : 0;
      if (fromMs && !Number.isNaN(fromMs) && pubMs < fromMs) return false;
      if (toMs && !Number.isNaN(toMs) && pubMs > toMs) return false;
      return true;
    })
    .map((a) => {
      if (tokens.length === 0) return { article: a, score: 1 };
      const titleNorm = viUnaccent(a.title);
      const sapoNorm = viUnaccent(a.sapo);
      const tagNorm = viUnaccent(a.tags.map((t) => t.name).join(" "));
      const bodyNorm = viUnaccent(
        a.body
          .map((b) => ("text" in b ? b.text : "items" in b ? b.items.join(" ") : ""))
          .join(" ")
      );

      let score = 0;
      if (titleNorm.includes(normQuery)) score += 10;
      if (sapoNorm.includes(normQuery)) score += 6;
      for (const tok of tokens) {
        if (titleNorm.includes(tok)) score += 4;
        if (sapoNorm.includes(tok)) score += 2;
        if (tagNorm.includes(tok)) score += 3;
        if (bodyNorm.includes(tok)) score += 1;
      }
      return { article: a, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((s) => s.article);
}

// ============================================================================
// MCP SNAPSHOT READS (Web CHỈ đọc từ bảng mcp_snapshots — không bao giờ gọi MCP)
// ============================================================================

export async function getLatestMarketSnapshots(): Promise<{
  mxvIndex: { data: MxvIndexData; fetchedAt: string } | null;
  quotes: { data: MarketCommodityQuote[]; fetchedAt: string; source: string } | null;
  allSnapshots: McpSnapshot[];
}> {
  let snapshots: McpSnapshot[] = [];

  const sb = getSupabasePublicClient();
  if (sb) {
    const { data, error } = await sb
      .from("mcp_latest_snapshots")
      .select("id, tool_name, params_hash, payload, fetched_at, ok");
    if (!error && data) {
      snapshots = data as McpSnapshot[];
    }
  } else {
    snapshots = [...getDemoState().snapshots];
  }

  const idxSnap = snapshots.find((s) => s.tool_name === "get_mxv_index" && s.ok);
  const overviewSnap = snapshots.find((s) => s.tool_name === "get_market_overview" && s.ok);

  const mxvData = idxSnap?.payload?.data as MxvIndexData | undefined;
  const overviewObj = overviewSnap?.payload?.data as
    | { quotes?: MarketCommodityQuote[]; source?: string }
    | undefined;

  return {
    mxvIndex:
      idxSnap && mxvData && typeof mxvData.value === "number"
        ? { data: mxvData, fetchedAt: idxSnap.fetched_at }
        : null,
    quotes:
      overviewSnap && Array.isArray(overviewObj?.quotes)
        ? {
            data: overviewObj.quotes,
            fetchedAt: overviewSnap.fetched_at,
            source: overviewObj.source ?? "MCP Hội Quán Trading (MXV)",
          }
        : null,
    allSnapshots: snapshots,
  };
}

export async function getSnapshotForEmbed(
  toolName: string,
  params: Record<string, unknown>
): Promise<McpSnapshot | null> {
  const { allSnapshots, quotes } = await getLatestMarketSnapshots();

  // Nếu embed tra cứu từng mã hàng hóa (get_commodity_quote), ưu tiên khớp symbol
  const symbol = typeof params.symbol === "string" ? params.symbol.toUpperCase() : null;
  if (toolName === "get_commodity_quote" && symbol) {
    const exact = allSnapshots.find(
      (s) => s.tool_name === toolName && s.params_hash.toUpperCase() === symbol
    );
    if (exact) return exact;
    const foundQuote = quotes?.data.find((q) => q.symbol.toUpperCase() === symbol);
    if (foundQuote && quotes) {
      return {
        id: 0,
        tool_name: toolName,
        params_hash: symbol,
        payload: { kind: "structured", data: foundQuote },
        fetched_at: quotes.fetchedAt,
        ok: true,
      };
    }
  }

  return allSnapshots.find((s) => s.tool_name === toolName) ?? null;
}

// ============================================================================
// ADMIN CRUD OPERATIONS
// ============================================================================

export async function listAllArticlesForAdmin(): Promise<Article[]> {
  const sb = getSupabaseServiceClient();
  if (sb) {
    const { data, error } = await sb
      .from("articles")
      .select(
        `
        id, slug, title, sapo, body, cover_id, category_id, author_id, status, is_featured,
        published_at, updated_at, created_at, source, source_ref,
        category:categories(id, slug, name, description, sort_order),
        author:authors(id, slug, name, title, bio, avatar_id, role),
        cover:media(id, url, width, height, alt, caption, credit, created_at),
        article_tags(tag:tags(id, slug, name))
      `
      )
      .order("updated_at", { ascending: false });
    if (!error && data) {
      return (data as unknown as Array<Record<string, unknown>>).map(mapSupabaseArticle);
    }
  }
  return [...getDemoState().articles].sort(
    (a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)
  );
}

export async function getArticleByIdForAdmin(id: string): Promise<Article | null> {
  const all = await listAllArticlesForAdmin();
  return all.find((a) => a.id === id) ?? null;
}

export async function saveArticleForAdmin(input: {
  id?: string;
  title: string;
  slug?: string;
  sapo: string;
  body: ArticleBlock[];
  category_id: string;
  author_id: string;
  cover_id?: string | null;
  tag_ids?: string[];
  status: ArticleStatus;
  is_featured?: boolean;
  published_at?: string | null;
}): Promise<Article> {
  const slug = input.slug?.trim() || slugifyVietnamese(input.title);
  const nowIso = new Date().toISOString();
  const effectivePublishedAt =
    input.status === "published"
      ? input.published_at || nowIso
      : input.status === "scheduled"
        ? input.published_at || nowIso
        : input.published_at ?? null;

  const sb = getSupabaseServiceClient();
  if (sb) {
    const payload = {
      title: input.title.trim(),
      slug,
      sapo: input.sapo.trim(),
      body: input.body,
      category_id: input.category_id,
      author_id: input.author_id,
      cover_id: input.cover_id || null,
      status: input.status,
      is_featured: Boolean(input.is_featured),
      published_at: effectivePublishedAt,
    };

    let articleId = input.id;
    if (articleId) {
      const { error } = await sb.from("articles").update(payload).eq("id", articleId);
      if (error) throw new Error(error.message);
    } else {
      const { data, error } = await sb.from("articles").insert(payload).select("id").single();
      if (error || !data) throw new Error(error?.message ?? "Không tạo được bài viết");
      articleId = data.id as string;
    }

    if (input.tag_ids) {
      await sb.from("article_tags").delete().eq("article_id", articleId);
      if (input.tag_ids.length > 0) {
        await sb
          .from("article_tags")
          .insert(input.tag_ids.map((tid) => ({ article_id: articleId, tag_id: tid })));
      }
    }

    const saved = await getArticleByIdForAdmin(articleId);
    if (!saved) throw new Error("Không tải lại được bài viết sau khi lưu");
    return saved;
  }

  // Demo mode mutation
  const state = getDemoState();
  const category = state.categories.find((c) => c.id === input.category_id) ?? state.categories[0];
  const author = state.authors.find((a) => a.id === input.author_id) ?? state.authors[0];
  const cover = input.cover_id ? state.media.find((m) => m.id === input.cover_id) ?? null : null;
  const tags = (input.tag_ids ?? [])
    .map((tid) => state.tags.find((t) => t.id === tid))
    .filter(Boolean) as Tag[];

  if (input.id) {
    const idx = state.articles.findIndex((a) => a.id === input.id);
    if (idx !== -1) {
      const updated: Article = {
        ...state.articles[idx],
        title: input.title.trim(),
        slug,
        sapo: input.sapo.trim(),
        body: input.body,
        category_id: category.id,
        category,
        author_id: author.id,
        author,
        cover_id: cover?.id ?? null,
        cover,
        tags,
        status: input.status,
        is_featured: Boolean(input.is_featured),
        published_at: effectivePublishedAt,
        updated_at: nowIso,
      };
      state.articles[idx] = updated;
      return updated;
    }
  }

  const created: Article = {
    id: `art-${randomUUID().slice(0, 8)}`,
    slug,
    title: input.title.trim(),
    sapo: input.sapo.trim(),
    body: input.body,
    cover_id: cover?.id ?? null,
    cover,
    category_id: category.id,
    category,
    author_id: author.id,
    author,
    tags,
    status: input.status,
    is_featured: Boolean(input.is_featured),
    published_at: effectivePublishedAt,
    updated_at: nowIso,
    created_at: nowIso,
    source: "editor",
    source_ref: null,
  };
  state.articles.unshift(created);
  return created;
}

export async function deleteArticleForAdmin(id: string): Promise<void> {
  const sb = getSupabaseServiceClient();
  if (sb) {
    const { error } = await sb.from("articles").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return;
  }
  const state = getDemoState();
  state.articles = state.articles.filter((a) => a.id !== id);
}

export async function listMedia(): Promise<Media[]> {
  const sb = getSupabasePublicClient();
  if (sb) {
    const { data, error } = await sb
      .from("media")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && data) return data as Media[];
  }
  return [...getDemoState().media];
}

export async function createMediaItem(input: {
  url: string;
  alt: string;
  caption: string;
  credit: string;
  width?: number;
  height?: number;
}): Promise<Media> {
  if (!input.alt.trim() || !input.credit.trim()) {
    throw new Error("Bắt buộc phải nhập văn bản thay thế (alt) và nguồn ảnh (credit).");
  }
  const sb = getSupabaseServiceClient();
  if (sb) {
    const { data, error } = await sb
      .from("media")
      .insert({
        url: input.url.trim(),
        alt: input.alt.trim(),
        caption: input.caption.trim(),
        credit: input.credit.trim(),
        width: input.width ?? 1200,
        height: input.height ?? 675,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Không lưu được media");
    return data as Media;
  }

  const item: Media = {
    id: `media-${randomUUID().slice(0, 8)}`,
    url: input.url.trim(),
    width: input.width ?? 1200,
    height: input.height ?? 675,
    alt: input.alt.trim(),
    caption: input.caption.trim(),
    credit: input.credit.trim(),
    created_at: new Date().toISOString(),
  };
  getDemoState().media.unshift(item);
  return item;
}

export async function createCategoryItem(input: {
  name: string;
  slug?: string;
  description?: string;
  sort_order?: number;
}): Promise<Category> {
  const slug = input.slug?.trim() || slugifyVietnamese(input.name);
  const sb = getSupabaseServiceClient();
  if (sb) {
    const { data, error } = await sb
      .from("categories")
      .insert({
        name: input.name.trim(),
        slug,
        description: (input.description ?? "").trim(),
        sort_order: input.sort_order ?? 10,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Không tạo được chuyên mục");
    return data as Category;
  }
  const item: Category = {
    id: `cat-${randomUUID().slice(0, 6)}`,
    slug,
    name: input.name.trim(),
    description: (input.description ?? "").trim(),
    sort_order: input.sort_order ?? getDemoState().categories.length + 1,
  };
  getDemoState().categories.push(item);
  return item;
}

// ============================================================================
// MCP ADMIN: TOOLS, LOGS, MANUAL IMPORT
// ============================================================================

export async function listMcpTools(): Promise<McpTool[]> {
  const sb = getSupabaseServiceClient();
  if (sb) {
    const { data, error } = await sb.from("mcp_tools").select("*").order("name");
    if (!error && data) return data as McpTool[];
  }
  return [...getDemoState().tools];
}

export async function updateMcpToolConfig(input: {
  name: string;
  enabled: boolean;
  usage: McpToolUsage;
  schedule_minutes: number;
  params: Record<string, unknown>;
  resetCircuit?: boolean;
}): Promise<McpTool> {
  const sb = getSupabaseServiceClient();
  if (sb) {
    const patch: Record<string, unknown> = {
      enabled: input.enabled,
      usage: input.usage,
      schedule_minutes: Math.max(1, input.schedule_minutes),
      params: input.params,
    };
    if (input.resetCircuit) {
      patch.consecutive_failures = 0;
      patch.first_failure_at = null;
      patch.circuit_open_until = null;
      patch.last_error = null;
    }
    const { data, error } = await sb
      .from("mcp_tools")
      .update(patch)
      .eq("name", input.name)
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Không cập nhật được MCP tool");
    return data as McpTool;
  }

  const state = getDemoState();
  const idx = state.tools.findIndex((t) => t.name === input.name);
  if (idx === -1) throw new Error("Không tìm thấy tool");
  const updated: McpTool = {
    ...state.tools[idx],
    enabled: input.enabled,
    usage: input.usage,
    schedule_minutes: Math.max(1, input.schedule_minutes),
    params: input.params,
    ...(input.resetCircuit
      ? {
          consecutive_failures: 0,
          first_failure_at: null,
          circuit_open_until: null,
          last_error: null,
        }
      : {}),
  };
  state.tools[idx] = updated;
  return updated;
}

export async function listMcpCallLogs(limit = 50): Promise<McpCallLog[]> {
  const sb = getSupabaseServiceClient();
  if (sb) {
    const { data, error } = await sb
      .from("mcp_call_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (!error && data) return data as McpCallLog[];
  }
  return getDemoState().logs.slice(0, limit);
}

/**
 * Kích hoạt nhập bài thủ công từ tool importer -> tạo bài nháp trạng thái `review` (không tự đăng)
 */
export async function triggerManualMcpImport(toolName: string): Promise<Article> {
  const nowIso = new Date().toISOString();
  const stamp = nowIso.slice(0, 16).replace("T", " ");
  const categories = await listCategories();
  const authors = await listAuthors();

  const saved = await saveArticleForAdmin({
    title: `[Chờ duyệt MCP] Bản tin nhập tay từ ${toolName} (${stamp})`,
    slug: slugifyVietnamese(`mcp-${toolName}-${Date.now()}`),
    sapo: `Bản nháp tạo từ nguồn MCP Hội Quán (${toolName}). Biên tập viên cần đối chiếu số liệu và biên tập lại trước khi chuyển trạng thái xuất bản.`,
    category_id: categories[0].id,
    author_id: authors[authors.length - 1]?.id ?? authors[0].id,
    status: "review",
    body: [
      {
        type: "paragraph",
        text: `Dữ liệu nhập thủ công từ tool ${toolName} lúc ${stamp} UTC. Hệ thống không tự động xuất bản nội dung từ MCP theo quy trình biên tập bắt buộc.`,
      },
      {
        type: "mcp_embed",
        toolName: "get_commodity_quote",
        params: { symbol: "CLEF27" },
        title: "Tham chiếu nhanh Dầu WTI kỳ hạn gần từ snapshot MCP",
      },
    ],
  });

  if (!isSupabaseConfigured()) {
    const state = getDemoState();
    const target = state.articles.find((a) => a.id === saved.id);
    if (target) {
      target.source = "mcp_import";
      target.source_ref = `${toolName}:manual:${Date.now()}`;
    }
    state.logs.unshift({
      id: state.nextLogId++,
      tool_name: toolName,
      params_hash: "manual",
      latency_ms: 192,
      status: "ok",
      error: null,
      created_at: nowIso,
    });
  }

  return saved;
}

// ============================================================================
// P4: API KEYS CHO MCP SERVER CỦA SITE (`/api/mcp`)
// ============================================================================

export async function listApiKeys(): Promise<ApiKeyRecord[]> {
  const sb = getSupabaseServiceClient();
  if (sb) {
    const { data, error } = await sb
      .from("api_keys")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && data) return data as ApiKeyRecord[];
  }
  return [...getDemoState().apiKeys];
}

export async function createApiKey(input: {
  name: string;
  rate_limit?: number;
}): Promise<{ record: ApiKeyRecord; plainKey: string }> {
  const plainKey = `hqt_${randomBytes(24).toString("hex")}`;
  const keyHash = sha256Hex(plainKey);
  const keyPrefix = plainKey.slice(0, 12);
  const rateLimit = Math.min(Math.max(input.rate_limit ?? 60, 1), 600);

  const sb = getSupabaseServiceClient();
  if (sb) {
    const { data, error } = await sb
      .from("api_keys")
      .insert({
        name: input.name.trim(),
        key_prefix: keyPrefix,
        key_hash: keyHash,
        rate_limit: rateLimit,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Không tạo được API key");
    return { record: data as ApiKeyRecord, plainKey };
  }

  const record: ApiKeyRecord = {
    id: `key-${randomUUID().slice(0, 8)}`,
    name: input.name.trim(),
    key_prefix: keyPrefix,
    key_hash: keyHash,
    rate_limit: rateLimit,
    last_used_at: null,
    revoked_at: null,
    created_at: new Date().toISOString(),
  };
  getDemoState().apiKeys.unshift(record);
  return { record, plainKey };
}

export async function revokeApiKey(id: string): Promise<void> {
  const nowIso = new Date().toISOString();
  const sb = getSupabaseServiceClient();
  if (sb) {
    const { error } = await sb.from("api_keys").update({ revoked_at: nowIso }).eq("id", id);
    if (error) throw new Error(error.message);
    return;
  }
  const found = getDemoState().apiKeys.find((k) => k.id === id);
  if (found) found.revoked_at = nowIso;
}

export async function verifyMcpApiKey(plainKey: string): Promise<ApiKeyRecord | null> {
  const keyHash = sha256Hex(plainKey);
  const sb = getSupabaseServiceClient();
  if (sb) {
    const { data, error } = await sb
      .from("api_keys")
      .select("*")
      .eq("key_hash", keyHash)
      .is("revoked_at", null)
      .single();
    if (error || !data) return null;
    await sb.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
    return data as ApiKeyRecord;
  }

  const found = getDemoState().apiKeys.find((k) => k.key_hash === keyHash && !k.revoked_at);
  if (found) {
    found.last_used_at = new Date().toISOString();
  }
  return found ?? null;
}

// ============================================================================
// HELPER MAPPER
// ============================================================================

function mapSupabaseArticle(row: Record<string, unknown>): Article {
  const rawTags = Array.isArray(row.article_tags) ? row.article_tags : [];
  const tags: Tag[] = rawTags
    .map((entry) => (entry as { tag?: Tag }).tag)
    .filter(Boolean) as Tag[];

  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    sapo: String(row.sapo),
    body: Array.isArray(row.body) ? (row.body as ArticleBlock[]) : [],
    cover_id: row.cover_id ? String(row.cover_id) : null,
    cover: (row.cover as Media | null) ?? null,
    category_id: String(row.category_id),
    category: row.category as Category,
    author_id: String(row.author_id),
    author: row.author as Author,
    tags,
    status: row.status as ArticleStatus,
    is_featured: Boolean(row.is_featured),
    published_at: row.published_at ? String(row.published_at) : null,
    updated_at: String(row.updated_at),
    created_at: String(row.created_at),
    source: (row.source as "editor" | "mcp_import") ?? "editor",
    source_ref: row.source_ref ? String(row.source_ref) : null,
  };
}
