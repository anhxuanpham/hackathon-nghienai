import type { Metadata } from "next";
import { ArticleListItem } from "@/components/ArticleListItem";
import { Footer } from "@/components/Footer";
import { Masthead } from "@/components/Masthead";
import { listCategories, searchPublishedArticles } from "@/lib/repository";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tìm kiếm bài viết",
  description: "Tìm kiếm tin tức hàng hóa phái sinh tiếng Việt có dấu hoặc không dấu.",
};

interface SearchPageProps {
  searchParams: Promise<{
    q?: string;
    "chuyen-muc"?: string;
    "thoi-gian"?: string;
  }>;
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const categorySlug = (sp["chuyen-muc"] ?? "").trim();
  const timeframe = (sp["thoi-gian"] ?? "").trim();

  let fromIso: string | undefined;
  const now = Date.now();
  if (timeframe === "24h") {
    fromIso = new Date(now - 24 * 3600 * 1000).toISOString();
  } else if (timeframe === "7d") {
    fromIso = new Date(now - 7 * 24 * 3600 * 1000).toISOString();
  } else if (timeframe === "30d") {
    fromIso = new Date(now - 30 * 24 * 3600 * 1000).toISOString();
  }

  const [categories, results] = await Promise.all([
    listCategories(),
    searchPublishedArticles({
      query: q,
      categorySlug: categorySlug || undefined,
      fromIso,
      limit: 30,
    }),
  ]);

  return (
    <div className="min-h-screen flex flex-col">
      <Masthead categories={categories} />

      <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-8 flex-1">
        <div className="max-w-[780px]">
          <div className="kicker">Tra cứu lưu trữ</div>
          <h1 className="font-serif text-[32px] font-bold text-ink mt-1 mb-4">
            Tìm kiếm bài viết
          </h1>

          <form
            action="/tim-kiem"
            method="GET"
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 pb-6 border-b border-ink"
          >
            <div className="sm:col-span-6">
              <label htmlFor="q" className="block text-[12px] uppercase tracking-[0.05em] text-ink-2 mb-1">
                Từ khóa (có hoặc không dấu)
              </label>
              <input
                id="q"
                name="q"
                type="search"
                defaultValue={q}
                placeholder="Ví dụ: dau wti, ca phe robusta, ky quy mxv"
                className="w-full border border-ink bg-paper px-3 py-2 text-[15px] text-ink rounded-[2px]"
              />
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="chuyen-muc"
                className="block text-[12px] uppercase tracking-[0.05em] text-ink-2 mb-1"
              >
                Chuyên mục
              </label>
              <select
                id="chuyen-muc"
                name="chuyen-muc"
                defaultValue={categorySlug}
                className="w-full border border-rule bg-paper px-3 py-2 text-[15px] text-ink rounded-[2px]"
              >
                <option value="">Tất cả chuyên mục</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="thoi-gian"
                className="block text-[12px] uppercase tracking-[0.05em] text-ink-2 mb-1"
              >
                Thời gian
              </label>
              <select
                id="thoi-gian"
                name="thoi-gian"
                defaultValue={timeframe}
                className="w-full border border-rule bg-paper px-3 py-2 text-[15px] text-ink rounded-[2px]"
              >
                <option value="">Mọi thời điểm</option>
                <option value="24h">24 giờ qua</option>
                <option value="7d">7 ngày qua</option>
                <option value="30d">30 ngày qua</option>
              </select>
            </div>

            <div className="sm:col-span-12 flex items-center gap-4 pt-1">
              <button
                type="submit"
                className="border border-ink bg-ink text-paper px-5 py-2 text-[14px] font-medium rounded-[2px] cursor-pointer hover:bg-accent hover:border-accent"
              >
                Tìm bài viết
              </button>
              <span className="text-[13px] text-ink-2 tabular">
                Tìm thấy <strong className="text-ink">{results.length}</strong> kết quả
                {q ? ` cho “${q}”` : ""}
              </span>
            </div>
          </form>

          <div className="divide-y divide-rule mt-2">
            {results.length > 0 ? (
              results.map((art) => <ArticleListItem key={art.id} article={art} />)
            ) : (
              <p className="py-8 text-[16px] text-ink-2">
                Không có bài viết nào khớp với tiêu chí lọc. Thử rút gọn từ khóa hoặc mở rộng khung
                thời gian.
              </p>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
