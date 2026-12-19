import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { canPublish, getAdminSession } from "@/lib/auth";
import {
  deleteArticleForAdmin,
  listAllArticlesForAdmin,
  saveArticleForAdmin,
} from "@/lib/repository";
import type { ArticleBlock, ArticleStatus } from "@/lib/types";

export async function GET() {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const articles = await listAllArticlesForAdmin();
  return NextResponse.json({ articles });
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    title?: string;
    slug?: string;
    sapo?: string;
    body?: ArticleBlock[];
    category_id?: string;
    author_id?: string;
    cover_id?: string | null;
    tag_ids?: string[];
    status?: ArticleStatus;
    is_featured?: boolean;
    published_at?: string | null;
  } | null;

  if (!body?.title?.trim() || !body.sapo?.trim() || !body.category_id) {
    return NextResponse.json(
      { error: "Tiêu đề, sapo và chuyên mục là bắt buộc." },
      { status: 400 }
    );
  }

  // Phân quyền: Tác giả (author) chỉ được lưu draft hoặc gửi review
  const requestedStatus: ArticleStatus = body.status ?? "draft";
  const finalStatus: ArticleStatus =
    !canPublish(session.role) &&
    ["scheduled", "published", "archived"].includes(requestedStatus)
      ? "review"
      : requestedStatus;

  try {
    const saved = await saveArticleForAdmin({
      id: body.id,
      title: body.title,
      slug: body.slug,
      sapo: body.sapo,
      body: Array.isArray(body.body) ? body.body : [],
      category_id: body.category_id,
      author_id: body.author_id || session.authorId,
      cover_id: body.cover_id ?? null,
      tag_ids: body.tag_ids,
      status: finalStatus,
      is_featured: body.is_featured,
      published_at: body.published_at ?? null,
    });

    revalidatePath("/");
    revalidatePath(`/${saved.category.slug}`);
    revalidatePath(`/${saved.category.slug}/${saved.slug}`);
    return NextResponse.json({ ok: true, article: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu bài viết" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getAdminSession();
  if (!session || !canPublish(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu id" }, { status: 400 });

  await deleteArticleForAdmin(id);
  revalidatePath("/");
  return NextResponse.json({ ok: true });
}
