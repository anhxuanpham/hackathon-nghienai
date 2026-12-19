import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleListItem } from "@/components/ArticleListItem";
import { Footer } from "@/components/Footer";
import { MarketTickerStrip } from "@/components/MarketTickerStrip";
import { Masthead } from "@/components/Masthead";
import {
  getCategoryBySlug,
  getLatestMarketSnapshots,
  listCategories,
  listPublishedArticles,
} from "@/lib/repository";

export const revalidate = 60;

const PAGE_SIZE = 10;

interface CategoryPageProps {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ trang?: string }>;
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { category: slug } = await params;
  const cat = await getCategoryBySlug(slug);
  if (!cat) return { title: "Không tìm thấy chuyên mục" };
  return {
    title: cat.name,
    description: cat.description,
  };
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const [{ category: slug }, sp] = await Promise.all([params, searchParams]);
  const page = Math.max(1, Number.parseInt(sp.trang ?? "1", 10) || 1);

  const [categories, category, market] = await Promise.all([
    listCategories(),
    getCategoryBySlug(slug),
    getLatestMarketSnapshots(),
  ]);

  if (!category) notFound();

  const { items, total } = await listPublishedArticles({
    categorySlug: category.slug,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  });

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="min-h-screen flex flex-col">
      <Masthead categories={categories} activeSlug={category.slug} />
      <MarketTickerStrip mxvIndex={market.mxvIndex} quotes={market.quotes} />

      <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-8 flex-1">
        <div className="max-w-[780px]">
          <div className="pb-5 border-b-2 border-ink">
            <div className="kicker">Chuyên mục</div>
            <h1 className="font-serif text-[34px] sm:text-[42px] font-bold text-ink mt-1 mb-2">
              {category.name}
            </h1>
            <p className="text-[16px] text-ink-2 m-0">{category.description}</p>
          </div>

          <div className="divide-y divide-rule">
            {items.length > 0 ? (
              items.map((art) => <ArticleListItem key={art.id} article={art} />)
            ) : (
              <p className="py-8 text-ink-2">Chưa có bài viết nào trong chuyên mục này.</p>
            )}
          </div>

          {totalPages > 1 && (
            <nav
              aria-label="Phân trang chuyên mục"
              className="mt-6 pt-4 border-t border-rule flex items-center justify-between text-[14px] tabular"
            >
              <span>
                Trang {page} / {totalPages} ({total} bài viết)
              </span>
              <div className="flex gap-4">
                {page > 1 && (
                  <Link
                    href={`/${category.slug}?trang=${page - 1}`}
                    className="text-ink hover:underline underline-offset-4"
                  >
                    ← Trang trước
                  </Link>
                )}
                {page < totalPages && (
                  <Link
                    href={`/${category.slug}?trang=${page + 1}`}
                    className="text-accent font-medium hover:underline underline-offset-4"
                  >
                    Trang sau →
                  </Link>
                )}
              </div>
            </nav>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
