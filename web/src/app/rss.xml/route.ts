import { listPublishedArticles } from "@/lib/repository";

export const revalidate = 300;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const { items } = await listPublishedArticles({ limit: 30 });

  const itemsXml = items
    .map((a) => {
      const link = `${siteUrl}/${a.category.slug}/${a.slug}`;
      const pubDate = new Date(a.published_at ?? a.created_at).toUTCString();
      return `    <item>
      <title>${escapeXml(a.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <description>${escapeXml(a.sapo)}</description>
      <category>${escapeXml(a.category.name)}</category>
      <author>${escapeXml(a.author.name)}</author>
      <pubDate>${pubDate}</pubDate>
    </item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Hội Quán Trading — Bản tin Hàng hóa Phái sinh MXV</title>
    <link>${escapeXml(siteUrl)}</link>
    <description>Tin tức và phân tích thị trường hàng hóa phái sinh liên thông MXV, tích hợp dữ liệu MCP Hội Quán Trading.</description>
    <language>vi</language>
    <atom:link href="${escapeXml(siteUrl)}/rss.xml" rel="self" type="application/rss+xml"/>
${itemsXml}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
