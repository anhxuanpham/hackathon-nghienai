import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleListItem } from "@/components/ArticleListItem";
import { Footer } from "@/components/Footer";
import { Masthead } from "@/components/Masthead";
import { getAuthorBySlug, listCategories, listPublishedArticles } from "@/lib/repository";

export const revalidate = 60;

interface AuthorPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: AuthorPageProps): Promise<Metadata> {
  const { slug } = await params;
  const author = await getAuthorBySlug(slug);
  if (!author) return { title: "Không tìm thấy tác giả" };
  return {
    title: `${author.name} — Tác giả`,
    description: author.bio,
  };
}

export default async function AuthorPage({ params }: AuthorPageProps) {
  const { slug } = await params;
  const [categories, author] = await Promise.all([listCategories(), getAuthorBySlug(slug)]);
  if (!author) notFound();

  const { items } = await listPublishedArticles({ authorSlug: author.slug, limit: 30 });

  return (
    <div className="min-h-screen flex flex-col">
      <Masthead categories={categories} />

      <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-8 flex-1">
        <div className="max-w-[780px]">
          <div className="pb-6 border-b-2 border-ink">
            <div className="kicker">Tác giả · {author.title}</div>
            <h1 className="font-serif text-[34px] font-bold text-ink mt-1 mb-2">{author.name}</h1>
            <p className="text-[16px] leading-relaxed text-ink-2 m-0">{author.bio}</p>
          </div>

          <h2 className="font-serif text-[20px] font-bold text-ink mt-6 mb-1">
            Bài viết đã xuất bản ({items.length})
          </h2>

          <div className="divide-y divide-rule">
            {items.length > 0 ? (
              items.map((art) => <ArticleListItem key={art.id} article={art} />)
            ) : (
              <p className="py-8 text-ink-2">Tác giả chưa có bài viết xuất bản.</p>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
