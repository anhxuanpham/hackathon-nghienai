import Link from "next/link";
import { ArticleListItem } from "@/components/ArticleListItem";
import { Footer } from "@/components/Footer";
import { MarketTickerStrip } from "@/components/MarketTickerStrip";
import { Masthead } from "@/components/Masthead";
import { formatExactDateTime, formatExactTime, isSignificantlyUpdated } from "@/lib/format";
import {
  getLatestMarketSnapshots,
  listCategories,
  listPublishedArticles,
} from "@/lib/repository";

export const revalidate = 60;

export default async function HomePage() {
  const [categories, { items: articles }, market] = await Promise.all([
    listCategories(),
    listPublishedArticles({ limit: 30 }),
    getLatestMarketSnapshots(),
  ]);

  const featured = articles.find((a) => a.is_featured) ?? articles[0] ?? null;
  const remaining = articles.filter((a) => a.id !== featured?.id);
  const latestWire = remaining.slice(0, 6);

  // Nhóm chuyên mục xếp khối theo chuẩn báo chí
  const sectionCategories = categories.filter((c) =>
    ["nong-san", "nang-luong", "kim-loai", "phan-tich", "kien-thuc", "hoi-quan"].includes(c.slug)
  );

  return (
    <div className="min-h-screen flex flex-col">
      <Masthead categories={categories} activeSlug="home" />
      <MarketTickerStrip mxvIndex={market.mxvIndex} quotes={market.quotes} />

      <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-7 flex-1">
        {/* Khu vực Trang nhất: Lưới 12 cột bất đối xứng (8 cột tin chính + 4 cột dòng tin mới) */}
        <section aria-label="Tin tiêu điểm và tin mới nhất" className="grid grid-cols-1 lg:grid-cols-12 gap-8 pb-8 border-b border-ink">
          {/* 8 cột: Tin chính */}
          <div className="lg:col-span-8 lg:pr-8 lg:border-r lg:border-rule">
            {featured ? (
              <article>
                <div className="flex flex-wrap items-center gap-2 text-[12px]">
                  <Link
                    href={`/${featured.category.slug}`}
                    className="kicker no-underline hover:underline"
                  >
                    {featured.category.name}
                  </Link>
                  <span className="text-ink-2" aria-hidden="true">·</span>
                  <time
                    dateTime={featured.published_at ?? featured.updated_at}
                    className="text-ink-2 tabular"
                  >
                    {formatExactDateTime(featured.published_at)}
                  </time>
                  {isSignificantlyUpdated(featured.published_at, featured.updated_at) && (
                    <span className="text-ink-2 tabular">
                      · Cập nhật {formatExactTime(featured.updated_at)}
                    </span>
                  )}
                </div>

                <h1 className="font-serif text-[30px] sm:text-[42px] font-bold leading-[1.14] tracking-[-0.015em] text-ink mt-2.5 mb-3">
                  <Link
                    href={`/${featured.category.slug}/${featured.slug}`}
                    className="headline-link"
                  >
                    {featured.title}
                  </Link>
                </h1>

                <p className="font-serif text-[19px] sm:text-[21px] leading-[1.48] text-ink-2 mt-0 mb-4">
                  {featured.sapo}
                </p>

                <div className="text-[13px] text-ink-2 mb-5">
                  Bởi{" "}
                  <Link
                    href={`/tac-gia/${featured.author.slug}`}
                    className="text-ink font-medium hover:underline underline-offset-2"
                  >
                    {featured.author.name}
                  </Link>
                  <span className="mx-2" aria-hidden="true">·</span>
                  <Link
                    href={`/${featured.category.slug}/${featured.slug}`}
                    className="text-accent font-medium no-underline hover:underline underline-offset-4"
                  >
                    Đọc toàn văn →
                  </Link>
                </div>

                {featured.cover && (
                  <figure className="m-0">
                    <Link href={`/${featured.category.slug}/${featured.slug}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={featured.cover.url}
                        alt={featured.cover.alt}
                        className="w-full h-auto border border-rule block"
                      />
                    </Link>
                    <figcaption className="mt-2 text-[13px] text-ink-2 leading-snug">
                      {featured.cover.caption}{" "}
                      <span className="text-ink-2/80">({featured.cover.credit})</span>
                    </figcaption>
                  </figure>
                )}
              </article>
            ) : (
              <p className="text-ink-2">Chưa có bài viết xuất bản.</p>
            )}
          </div>

          {/* 4 cột: Cột tin mới theo giờ */}
          <aside className="lg:col-span-4">
            <div className="flex items-baseline justify-between pb-2 border-b-2 border-ink">
              <h2 className="font-serif text-[20px] font-bold text-ink m-0">Mới cập nhật</h2>
              <span className="text-[12px] text-ink-2 tabular">Theo giờ VN</span>
            </div>
            <div className="divide-y divide-rule">
              {latestWire.map((art) => (
                <ArticleListItem key={art.id} article={art} showSapo={false} compact />
              ))}
            </div>
          </aside>
        </section>

        {/* Các chuyên mục xếp khối với đường kẻ mảnh 1px */}
        <section aria-label="Tin theo chuyên mục" className="pt-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
            {sectionCategories.map((cat) => {
              const catArticles = articles.filter((a) => a.category.slug === cat.slug).slice(0, 3);
              return (
                <div key={cat.id} className="border-t-2 border-ink pt-3">
                  <div className="flex items-baseline justify-between mb-1">
                    <h2 className="font-serif text-[22px] font-bold text-ink m-0">
                      <Link href={`/${cat.slug}`} className="headline-link">
                        {cat.name}
                      </Link>
                    </h2>
                    <Link
                      href={`/${cat.slug}`}
                      className="text-[13px] text-accent no-underline hover:underline underline-offset-4"
                    >
                      Xem mục →
                    </Link>
                  </div>
                  <p className="text-[13px] text-ink-2 mt-0 mb-3">{cat.description}</p>

                  {catArticles.length > 0 ? (
                    <div className="divide-y divide-rule border-t border-rule">
                      {catArticles.map((art, idx) => (
                        <ArticleListItem
                          key={art.id}
                          article={art}
                          showSapo={idx === 0}
                          compact={idx > 0}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="text-[14px] text-ink-2 border-t border-rule pt-3">
                      Chưa có bản tin mới trong chuyên mục này.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
