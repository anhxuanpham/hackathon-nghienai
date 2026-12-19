import { NextResponse } from "next/server";
import { canManageMcp, canPublish, getAdminSession } from "@/lib/auth";
import {
  createApiKey,
  createCategoryItem,
  createMediaItem,
  listApiKeys,
  listCategories,
  listMedia,
  revokeApiKey,
} from "@/lib/repository";

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const resource = new URL(request.url).searchParams.get("resource");
  if (resource === "categories") {
    return NextResponse.json({ categories: await listCategories() });
  }
  if (resource === "media") {
    return NextResponse.json({ media: await listMedia() });
  }
  if (resource === "api-keys") {
    if (!canManageMcp(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json({ apiKeys: await listApiKeys() });
  }
  return NextResponse.json({ error: "Invalid resource" }, { status: 400 });
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const resource = String(body.resource ?? "");

  try {
    if (resource === "categories") {
      if (!canPublish(session.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const category = await createCategoryItem({
        name: String(body.name ?? ""),
        slug: typeof body.slug === "string" ? body.slug : undefined,
        description: typeof body.description === "string" ? body.description : "",
        sort_order: typeof body.sort_order === "number" ? body.sort_order : undefined,
      });
      return NextResponse.json({ ok: true, category });
    }

    if (resource === "media") {
      const media = await createMediaItem({
        url: String(body.url ?? ""),
        alt: String(body.alt ?? ""),
        caption: String(body.caption ?? ""),
        credit: String(body.credit ?? ""),
      });
      return NextResponse.json({ ok: true, media });
    }

    if (resource === "api-keys") {
      if (!canManageMcp(session.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const created = await createApiKey({
        name: String(body.name ?? "MCP Client Key"),
        rate_limit: typeof body.rate_limit === "number" ? body.rate_limit : 60,
      });
      return NextResponse.json({ ok: true, ...created });
    }

    return NextResponse.json({ error: "Invalid resource" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Thao tác thất bại" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getAdminSession();
  if (!session || !canManageMcp(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const url = new URL(request.url);
  const resource = url.searchParams.get("resource");
  const id = url.searchParams.get("id");

  if (resource === "api-keys" && id) {
    await revokeApiKey(id);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Invalid request" }, { status: 400 });
}
