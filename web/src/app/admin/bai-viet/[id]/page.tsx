import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { ArticleEditorClient } from "@/components/admin/ArticleEditorClient";
import { getAdminSession } from "@/lib/auth";
import {
  getArticleByIdForAdmin,
  listAuthors,
  listCategories,
  listMedia,
  listTags,
} from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function EditArticlePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  const { id } = await params;
  const [article, categories, authors, tags, media] = await Promise.all([
    getArticleByIdForAdmin(id),
    listCategories(),
    listAuthors(),
    listTags(),
    listMedia(),
  ]);

  if (!article) notFound();

  return (
    <AdminShell session={session}>
      <div className="pb-5 mb-6 border-b border-ink">
        <div className="kicker">
          Chỉnh sửa bài viết · {article.source === "mcp_import" ? "Nhập từ MCP" : "Biên tập"}
        </div>
        <h1 className="font-serif text-[28px] font-bold text-ink mt-1 mb-0">{article.title}</h1>
      </div>

      <ArticleEditorClient
        article={article}
        categories={categories}
        authors={authors}
        tags={tags}
        media={media}
        currentRole={session.role}
        defaultAuthorId={session.authorId}
      />
    </AdminShell>
  );
}
