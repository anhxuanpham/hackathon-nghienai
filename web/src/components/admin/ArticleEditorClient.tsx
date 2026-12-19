"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { slugifyVietnamese } from "@/lib/format";
import type {
  Article,
  ArticleBlock,
  ArticleStatus,
  Author,
  AuthorRole,
  Category,
  Media,
  Tag,
} from "@/lib/types";

interface ArticleEditorClientProps {
  article?: Article;
  categories: Category[];
  authors: Author[];
  tags: Tag[];
  media: Media[];
  currentRole: AuthorRole;
  defaultAuthorId: string;
}

export function ArticleEditorClient({
  article,
  categories,
  authors,
  tags,
  media,
  currentRole,
  defaultAuthorId,
}: ArticleEditorClientProps) {
  const router = useRouter();
  const canPublish = currentRole === "editor" || currentRole === "admin";

  const [title, setTitle] = useState(article?.title ?? "");
  const [slug, setSlug] = useState(article?.slug ?? "");
  const [sapo, setSapo] = useState(article?.sapo ?? "");
  const [categoryId, setCategoryId] = useState(article?.category_id ?? categories[0]?.id ?? "");
  const [authorId, setAuthorId] = useState(article?.author_id ?? defaultAuthorId);
  const [coverId, setCoverId] = useState(article?.cover_id ?? "");
  const [status, setStatus] = useState<ArticleStatus>(article?.status ?? "draft");
  const [isFeatured, setIsFeatured] = useState(Boolean(article?.is_featured));
  const [publishedAt, setPublishedAt] = useState(
    article?.published_at ? article.published_at.slice(0, 16) : ""
  );
  const [selectedTags, setSelectedTags] = useState<string[]>(
    article?.tags.map((t) => t.id) ?? []
  );
  const [blocks, setBlocks] = useState<ArticleBlock[]>(
    article?.body && article.body.length > 0
      ? article.body
      : [{ type: "paragraph", text: "" }]
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  function addBlock(type: ArticleBlock["type"]) {
    if (type === "paragraph") setBlocks((b) => [...b, { type: "paragraph", text: "" }]);
    if (type === "heading") setBlocks((b) => [...b, { type: "heading", level: 2, text: "" }]);
    if (type === "quote") setBlocks((b) => [...b, { type: "quote", text: "", attribution: "" }]);
    if (type === "list") setBlocks((b) => [...b, { type: "list", ordered: false, items: [""] }]);
    if (type === "mcp_embed") {
      setBlocks((b) => [
        ...b,
        {
          type: "mcp_embed",
          toolName: "get_commodity_quote",
          params: { symbol: "CLEF27" },
          title: "Dữ liệu hợp đồng hàng hóa từ MCP",
        },
      ]);
    }
  }

  function updateBlock(index: number, next: ArticleBlock) {
    setBlocks((prev) => prev.map((item, i) => (i === index ? next : item)));
  }

  function removeBlock(index: number) {
    setBlocks((prev) => prev.filter((_, i) => i !== index));
  }

  function toggleTag(id: string) {
    setSelectedTags((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/articles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: article?.id,
          title,
          slug: slug.trim() || slugifyVietnamese(title),
          sapo,
          category_id: categoryId,
          author_id: authorId,
          cover_id: coverId || null,
          tag_ids: selectedTags,
          status,
          is_featured: isFeatured,
          published_at: publishedAt ? new Date(publishedAt).toISOString() : null,
          body: blocks,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; article?: Article };
      if (!res.ok) {
        setFeedback(`Lỗi: ${data.error ?? "Không lưu được bài viết"}`);
        return;
      }
      setFeedback("Đã lưu bài viết thành công.");
      if (!article && data.article?.id) {
        router.push(`/admin/bai-viet/${data.article.id}`);
      } else {
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      {/* Cột soạn nội dung (8 cột) */}
      <div className="lg:col-span-8 space-y-5">
        <div>
          <label className="block text-[12px] uppercase tracking-[0.05em] text-ink-2 mb-1">
            Tiêu đề bài viết
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!article) setSlug(slugifyVietnamese(e.target.value));
            }}
            placeholder="Nhập tiêu đề cụ thể, có số liệu..."
            className="w-full border border-ink bg-paper px-3 py-2 font-serif text-[22px] font-bold rounded-[2px]"
          />
        </div>

        <div>
          <label className="block text-[12px] uppercase tracking-[0.05em] text-ink-2 mb-1">
            Đường dẫn (slug)
          </label>
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="w-full border border-rule bg-paper px-3 py-1.5 font-mono text-[13px] rounded-[2px]"
          />
        </div>

        <div>
          <label className="block text-[12px] uppercase tracking-[0.05em] text-ink-2 mb-1">
            Sapo (tóm tắt dẫn nhập)
          </label>
          <textarea
            required
            rows={3}
            value={sapo}
            onChange={(e) => setSapo(e.target.value)}
            className="w-full border border-rule bg-paper px-3 py-2 text-[15px] rounded-[2px]"
          />
        </div>

        {/* Trình soạn theo JSON block */}
        <div className="border-t-2 border-ink pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-serif text-[20px] font-bold m-0">Thân bài (JSON Blocks)</h2>
            <div className="flex flex-wrap gap-2 text-[13px]">
              <button
                type="button"
                onClick={() => addBlock("paragraph")}
                className="border border-rule px-2.5 py-1 bg-paper cursor-pointer hover:border-ink"
              >
                + Đoạn văn
              </button>
              <button
                type="button"
                onClick={() => addBlock("heading")}
                className="border border-rule px-2.5 py-1 bg-paper cursor-pointer hover:border-ink"
              >
                + Tiêu đề mục
              </button>
              <button
                type="button"
                onClick={() => addBlock("quote")}
                className="border border-rule px-2.5 py-1 bg-paper cursor-pointer hover:border-ink"
              >
                + Trích dẫn
              </button>
              <button
                type="button"
                onClick={() => addBlock("list")}
                className="border border-rule px-2.5 py-1 bg-paper cursor-pointer hover:border-ink"
              >
                + Danh sách
              </button>
              <button
                type="button"
                onClick={() => addBlock("mcp_embed")}
                className="border border-accent text-accent px-2.5 py-1 bg-paper cursor-pointer font-medium"
              >
                + Chèn dữ liệu MCP
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {blocks.map((block, idx) => (
              <div key={idx} className="border border-rule p-3.5 bg-paper-alt/35">
                <div className="flex items-center justify-between mb-2 text-[12px]">
                  <span className="uppercase tracking-[0.06em] font-semibold text-accent">
                    Block #{idx + 1}: {block.type}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeBlock(idx)}
                    className="text-down bg-transparent border-0 cursor-pointer hover:underline"
                  >
                    Xóa block
                  </button>
                </div>

                {block.type === "paragraph" && (
                  <textarea
                    rows={3}
                    value={block.text}
                    onChange={(e) => updateBlock(idx, { ...block, text: e.target.value })}
                    className="w-full border border-rule bg-paper px-3 py-2 text-[15px]"
                  />
                )}

                {block.type === "heading" && (
                  <input
                    type="text"
                    value={block.text}
                    onChange={(e) => updateBlock(idx, { ...block, text: e.target.value })}
                    placeholder="Tiêu đề mục (H2)"
                    className="w-full border border-rule bg-paper px-3 py-1.5 font-serif text-[18px] font-bold"
                  />
                )}

                {block.type === "quote" && (
                  <div className="space-y-2">
                    <textarea
                      rows={2}
                      value={block.text}
                      onChange={(e) => updateBlock(idx, { ...block, text: e.target.value })}
                      placeholder="Nội dung trích dẫn..."
                      className="w-full border border-rule bg-paper px-3 py-1.5 text-[15px]"
                    />
                    <input
                      type="text"
                      value={block.attribution ?? ""}
                      onChange={(e) => updateBlock(idx, { ...block, attribution: e.target.value })}
                      placeholder="Nguồn phát biểu / chức danh"
                      className="w-full border border-rule bg-paper px-3 py-1.5 text-[13px]"
                    />
                  </div>
                )}

                {block.type === "list" && (
                  <textarea
                    rows={3}
                    value={block.items.join("\n")}
                    onChange={(e) =>
                      updateBlock(idx, { ...block, items: e.target.value.split("\n") })
                    }
                    placeholder="Mỗi dòng là một mục danh sách..."
                    className="w-full border border-rule bg-paper px-3 py-1.5 text-[14px]"
                  />
                )}

                {block.type === "mcp_embed" && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[13px]">
                    <div>
                      <label className="block text-ink-2 mb-1">Tên MCP Tool</label>
                      <input
                        type="text"
                        value={block.toolName}
                        onChange={(e) => updateBlock(idx, { ...block, toolName: e.target.value })}
                        className="w-full border border-rule bg-paper px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-ink-2 mb-1">Mã hợp đồng (params.symbol)</label>
                      <input
                        type="text"
                        value={String(block.params.symbol ?? "")}
                        onChange={(e) =>
                          updateBlock(idx, { ...block, params: { symbol: e.target.value.toUpperCase() } })
                        }
                        placeholder="CLEF27, LRCH27, SIEH27..."
                        className="w-full border border-rule bg-paper px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-ink-2 mb-1">Tiêu đề khối dữ liệu</label>
                      <input
                        type="text"
                        value={block.title ?? ""}
                        onChange={(e) => updateBlock(idx, { ...block, title: e.target.value })}
                        className="w-full border border-rule bg-paper px-2.5 py-1.5"
                      />
                    </div>
                  </div>
                )}

                {(block.type === "table" || block.type === "image") && (
                  <p className="text-[13px] text-ink-2 m-0">
                    Block cấu trúc <code>{block.type}</code> đang được giữ nguyên khi lưu.
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Cột thiết lập xuất bản (4 cột) */}
      <aside className="lg:col-span-4 space-y-5 lg:pl-6 lg:border-l lg:border-rule">
        <div className="border-t-2 border-ink pt-3 space-y-4">
          <h2 className="font-serif text-[20px] font-bold m-0">Xuất bản & Phân loại</h2>

          <div>
            <label className="block text-[12px] uppercase tracking-[0.05em] text-ink-2 mb-1">
              Trạng thái quy trình
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ArticleStatus)}
              className="w-full border border-ink bg-paper px-3 py-2 text-[14px]"
            >
              <option value="draft">Nháp (draft)</option>
              <option value="review">Chờ duyệt (review)</option>
              {canPublish && <option value="scheduled">Hẹn giờ đăng (scheduled)</option>}
              {canPublish && <option value="published">Xuất bản ngay (published)</option>}
              {canPublish && <option value="archived">Lưu trữ (archived)</option>}
            </select>
            {!canPublish && (
              <p className="text-[12px] text-ink-2 mt-1 mb-0">
                Vai trò Tác giả chỉ có thể lưu nháp hoặc gửi duyệt cho biên tập viên.
              </p>
            )}
          </div>

          {(status === "scheduled" || status === "published") && (
            <div>
              <label className="block text-[12px] uppercase tracking-[0.05em] text-ink-2 mb-1">
                Giờ xuất bản / Hẹn giờ
              </label>
              <input
                type="datetime-local"
                value={publishedAt}
                onChange={(e) => setPublishedAt(e.target.value)}
                className="w-full border border-rule bg-paper px-3 py-1.5 text-[14px] tabular"
              />
            </div>
          )}

          <div>
            <label className="block text-[12px] uppercase tracking-[0.05em] text-ink-2 mb-1">
              Chuyên mục
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full border border-rule bg-paper px-3 py-2 text-[14px]"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[12px] uppercase tracking-[0.05em] text-ink-2 mb-1">
              Tác giả (Byline)
            </label>
            <select
              value={authorId}
              onChange={(e) => setAuthorId(e.target.value)}
              className="w-full border border-rule bg-paper px-3 py-2 text-[14px]"
            >
              {authors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[12px] uppercase tracking-[0.05em] text-ink-2 mb-1">
              Ảnh / Biểu đồ đại diện (không bắt buộc)
            </label>
            <select
              value={coverId}
              onChange={(e) => setCoverId(e.target.value)}
              className="w-full border border-rule bg-paper px-3 py-2 text-[14px]"
            >
              <option value="">— Không dùng ảnh (chỉ chữ) —</option>
              {media.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.alt.slice(0, 60)}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 text-[14px] cursor-pointer">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
            />
            <span>Đưa lên vị trí tin chính Trang nhất (8 cột)</span>
          </label>

          <div>
            <div className="text-[12px] uppercase tracking-[0.05em] text-ink-2 mb-1.5">Thẻ chủ đề</div>
            <div className="flex flex-wrap gap-2">
              {tags.map((t) => {
                const active = selectedTags.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTag(t.id)}
                    className={`border px-2 py-0.5 text-[12px] cursor-pointer ${
                      active
                        ? "border-ink bg-ink text-paper"
                        : "border-rule bg-paper text-ink hover:border-ink"
                    }`}
                  >
                    #{t.name}
                  </button>
                );
              })}
            </div>
          </div>

          {feedback && (
            <p className="text-[13px] border-l-2 border-accent pl-3 py-1 m-0 text-ink">
              {feedback}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full border border-ink bg-ink text-paper py-2.5 text-[14px] font-medium cursor-pointer hover:bg-accent hover:border-accent disabled:opacity-50"
          >
            {saving ? "Đang lưu..." : article ? "Lưu cập nhật bài viết" : "Tạo bài viết"}
          </button>
        </div>
      </aside>
    </form>
  );
}
