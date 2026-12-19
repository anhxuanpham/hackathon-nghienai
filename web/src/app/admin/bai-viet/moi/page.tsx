import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { ArticleEditorClient } from "@/components/admin/ArticleEditorClient";
import { getAdminSession } from "@/lib/auth";
import { listAuthors, listCategories, listMedia, listTags } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function NewArticlePage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  const [categories, authors, tags, media] = await Promise.all([
    listCategories(),
    listAuthors(),
    listTags(),
    listMedia(),
  ]);

  return (
    <AdminShell session={session}>
      <div className="pb-5 mb-6 border-b border-ink">
        <div className="kicker">Trình soạn thảo</div>
        <h1 className="font-serif text-[32px] font-bold text-ink mt-1 mb-0">Soạn bài viết mới</h1>
      </div>

      <ArticleEditorClient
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
