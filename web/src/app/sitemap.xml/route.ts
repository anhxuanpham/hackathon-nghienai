import { listAuthors, listCategories, listPublishedArticles, listTags } from "@/lib/repository";

export const revalidate = 300;

export async function GET() {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const [categories, tags, authors, { items: articles }] = await Promise.all([
    listCategories(),
    listTags(),
    listAuthors(),
    listPublishedArticles({ limit: 50 }),
  ]);

  const staticPaths = ["", "/thi-truong", "/gioi-thieu", "/mien-tru-trach-nhiem"];
  const urls: Array<{ loc: string; lastmod?: string; priority: string }> = [
    ...staticPaths.map((p) => ({ loc: `${siteUrl}${p}`, priority: p === "" ? "1.0" : "0.8" })),
    ...categories.map((c) => ({ loc: `${siteUrl}/${c.slug}`, priority: "0.8" })),
    ...articles.map((a) => ({
      loc: `${siteUrl}/${a.category.slug}/${a.slug}`,
      lastmod: new Date(a.updated_at).toISOString(),
      priority: "0.9",
    })),
    ...tags.map((t) => ({ loc: `${siteUrl}/tag/${t.slug}`, priority: "0.5" })),
    ...authors.map((au) => ({ loc: `${siteUrl}/tac-gia/${au.slug}`, priority: "0.5" })),
  ];

  const body = urls
    .map(
      (u) => `  <url>
    <loc>${u.loc}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ""}
    <priority>${u.priority}</priority>
  </url>`
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
