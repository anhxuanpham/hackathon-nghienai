import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleListItem } from "@/components/ArticleListItem";
import { Footer } from "@/components/Footer";
import { Masthead } from "@/components/Masthead";
import { getTagBySlug, listCategories, listPublishedArticles } from "@/lib/repository";

export const revalidate = 60;

interface TagPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: TagPageProps): Promise<Metadata> {
  const { slug } = await params;
  const tag = await getTagBySlug(slug);
  if (!tag) return { title: "Không tìm thấy chủ đề" };
  return {
    title: `Chủ đề: ${tag.name}`,
    description: `Danh sách bài viết gắn thẻ ${tag.name} trên Hội Quán Trading.`,
  };
}

export default async function TagPage({ params }: TagPageProps) {
  const { slug } = await params;
  const [categories, tag] = await Promise.all([listCategories(), getTagBySlug(slug)]);
  if (!tag) notFound();

  const { items } = await listPublishedArticles({ tagSlug: tag.slug, limit: 30 });

  return (
    <div className="min-h-screen flex flex-col">
      <Masthead categories={categories} />

      <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-8 flex-1">
        <div className="max-w-[780px]">
          <div className="pb-5 border-b-2 border-ink">
            <div className="kicker">Chủ đề / Tag</div>
            <h1 className="font-serif text-[34px] font-bold text-ink mt-1 mb-0">#{tag.name}</h1>
          </div>

          <div className="divide-y divide-rule">
            {items.length > 0 ? (
              items.map((art) => <ArticleListItem key={art.id} article={art} />)
            ) : (
              <p className="py-8 text-ink-2">Chưa có bài viết nào gắn thẻ này.</p>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
