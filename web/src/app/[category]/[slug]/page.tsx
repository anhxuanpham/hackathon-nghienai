import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleBody } from "@/components/ArticleBody";
import { ArticleListItem } from "@/components/ArticleListItem";
import { Footer } from "@/components/Footer";
import { MarketTickerStrip } from "@/components/MarketTickerStrip";
import { Masthead } from "@/components/Masthead";
import { formatExactDateTime, formatExactTime, isSignificantlyUpdated } from "@/lib/format";
import {
  getLatestMarketSnapshots,
  getPublishedArticleBySlug,
  listCategories,
  listPublishedArticles,
} from "@/lib/repository";

export const revalidate = 300;

interface ArticlePageProps {
  params: Promise<{ category: string; slug: string }>;
}

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await getPublishedArticleBySlug(slug);
  if (!article) return { title: "Không tìm thấy bài viết" };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const url = `${siteUrl}/${article.category.slug}/${article.slug}`;

  return {
    title: article.title,
    description: article.sapo,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      url,
      title: article.title,
      description: article.sapo,
      publishedTime: article.published_at ?? undefined,
      modifiedTime: article.updated_at,
      authors: [article.author.name],
      section: article.category.name,
      images: article.cover ? [{ url: article.cover.url, alt: article.cover.alt }] : undefined,
    },
  };
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const { category: catSlug, slug } = await params;

  const [categories, article, market] = await Promise.all([
    listCategories(),
    getPublishedArticleBySlug(slug),
    getLatestMarketSnapshots(),
  ]);

  if (!article || article.category.slug !== catSlug) {
    notFound();
  }

  const { items: relatedPool } = await listPublishedArticles({
    categorySlug: article.category.slug,
    limit: 5,
  });
  const related = relatedPool.filter((a) => a.id !== article.id).slice(0, 4);

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const canonicalUrl = `${siteUrl}/${article.category.slug}/${article.slug}`;

  // Schema.org NewsArticle JSON-LD
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title,
    description: article.sapo,
    datePublished: article.published_at ?? article.created_at,
    dateModified: article.updated_at,
    mainEntityOfPage: canonicalUrl,
    articleSection: article.category.name,
    inLanguage: "vi-VN",
    author: {
      "@type": "Person",
      name: article.author.name,
      url: `${siteUrl}/tac-gia/${article.author.slug}`,
    },
    publisher: {
      "@type": "Organization",
      name: "Hội Quán Trading",
      url: siteUrl,
    },
    ...(article.cover ? { image: [`${siteUrl}${article.cover.url}`] } : {}),
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Masthead categories={categories} activeSlug={article.category.slug} />
      <MarketTickerStrip mxvIndex={market.mxvIndex} quotes={market.quotes} />

      <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-8 flex-1">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Cột nội dung chính (8 cột) */}
          <article className="lg:col-span-8">
            <header className="pb-5 border-b border-rule">
              <div className="flex items-center gap-2 text-[12px]">
                <Link
                  href={`/${article.category.slug}`}
                  className="kicker no-underline hover:underline"
                >
                  {article.category.name}
                </Link>
                {article.source === "mcp_import" && (
                  <>
                    <span className="text-ink-2">·</span>
                    <span className="text-ink-2">Biên tập từ nguồn dữ liệu MCP</span>
                  </>
                )}
              </div>

              <h1 className="font-serif text-[30px] sm:text-[42px] font-bold leading-[1.16] tracking-[-0.015em] text-ink mt-2.5 mb-3.5">
                {article.title}
              </h1>

              <p className="font-serif text-[20px] leading-[1.48] text-ink-2 m-0">
                {article.sapo}
              </p>

              <div className="mt-5 pt-4 border-t border-rule flex flex-wrap items-center justify-between gap-2 text-[14px]">
                <div>
                  <span className="text-ink-2">Bởi </span>
                  <Link
                    href={`/tac-gia/${article.author.slug}`}
                    className="font-semibold text-ink hover:underline underline-offset-2"
                  >
                    {article.author.name}
                  </Link>
                  <span className="text-ink-2"> — {article.author.title}</span>
                </div>
                <div className="text-[13px] text-ink-2 tabular">
                  <time dateTime={article.published_at ?? article.updated_at}>
                    {formatExactDateTime(article.published_at)}
                  </time>
                  {isSignificantlyUpdated(article.published_at, article.updated_at) && (
                    <span> · Cập nhật {formatExactTime(article.updated_at)}</span>
                  )}
                </div>
              </div>
            </header>

            {article.cover && (
              <figure className="my-6">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={article.cover.url}
                  alt={article.cover.alt}
                  className="w-full h-auto border border-rule block"
                />
                <figcaption className="mt-2 text-[14px] text-ink-2 leading-snug">
                  {article.cover.caption}{" "}
                  <span className="text-ink-2/80">Nguồn: {article.cover.credit}</span>
                </figcaption>
              </figure>
            )}

            <div className="mt-6">
              <ArticleBody blocks={article.body} />
            </div>

            {/* Thẻ từ khóa */}
            {article.tags.length > 0 && (
              <div className="mt-8 pt-4 border-t border-rule flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px]">
                <span className="text-[12px] uppercase tracking-[0.06em] text-ink-2 font-semibold">
                  Chủ đề:
                </span>
                {article.tags.map((tag) => (
                  <Link
                    key={tag.id}
                    href={`/tag/${tag.slug}`}
                    className="text-ink underline decoration-rule underline-offset-4 hover:decoration-accent"
                  >
                    #{tag.name}
                  </Link>
                ))}
              </div>
            )}

            {/* Miễn trừ ngay dưới bài */}
            <p className="mt-6 pt-4 border-t border-rule text-[13px] text-ink-2">
              <em>
                Thông tin trong bài mang tính tham khảo và phân tích thị trường, không phải khuyến
                nghị mua/bán hợp đồng hàng hóa phái sinh.
              </em>
            </p>
          </article>

          {/* Cột phải: Tin cùng chuyên mục (4 cột) */}
          <aside className="lg:col-span-4 lg:pl-8 lg:border-l lg:border-rule">
            <div className="border-t-2 border-ink pt-3">
              <h2 className="font-serif text-[20px] font-bold text-ink mt-0 mb-2">
                Cùng chuyên mục {article.category.name}
              </h2>
              <div className="divide-y divide-rule">
                {related.length > 0 ? (
                  related.map((item) => (
                    <ArticleListItem key={item.id} article={item} showSapo={false} compact />
                  ))
                ) : (
                  <p className="text-[14px] text-ink-2 py-3">
                    Đang cập nhật thêm bài viết cùng chuyên mục.
                  </p>
                )}
              </div>
            </div>
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}
