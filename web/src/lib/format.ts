import type { Article, ArticleBlock } from "./types";

const VN_TZ = "Asia/Ho_Chi_Minh";

/**
 * Định dạng giờ đăng chuẩn báo chí: "10:26, 19/12/2026" (KHÔNG dùng "2 giờ trước")
 */
export function formatExactDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";

  const parts = new Intl.DateTimeFormat("vi-VN", {
    timeZone: VN_TZ,
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour12: false,
  }).formatToParts(d);

  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("hour")}:${get("minute")}, ${get("day")}/${get("month")}/${get("year")}`;
}

export function formatExactTime(iso: string | null | undefined): string {
  if (!iso) return "--:--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: VN_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function formatVietnameseHeaderDate(date = new Date()): string {
  const formatted = new Intl.DateTimeFormat("vi-VN", {
    timeZone: VN_TZ,
    weekday: "long",
    day: "numeric",
    month: "numeric",
    year: "numeric",
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function isSignificantlyUpdated(publishedAt: string | null, updatedAt: string): boolean {
  if (!publishedAt) return false;
  return Date.parse(updatedAt) - Date.parse(publishedAt) > 5 * 60 * 1000;
}

/** Bỏ dấu tiếng Việt phục vụ tìm kiếm có/không dấu & tạo slug */
export function viUnaccent(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

export function slugifyVietnamese(input: string): string {
  return viUnaccent(input)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
}

export function formatNumber(n: number, decimals = 2): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);
}

export function formatPriceChange(change: number, pct: number): {
  direction: "up" | "down" | "flat";
  text: string;
} {
  if (change > 0) {
    return {
      direction: "up",
      text: `▲ +${formatNumber(change, 2)} (+${formatNumber(pct, 2)}%)`,
    };
  }
  if (change < 0) {
    // Dùng dấu trừ toán học Unicode U+2212 theo đúng spec
    return {
      direction: "down",
      text: `▼ −${formatNumber(Math.abs(change), 2)} (−${formatNumber(Math.abs(pct), 2)}%)`,
    };
  }
  return {
    direction: "flat",
    text: `0.00 (0.00%)`,
  };
}

/** Chuyển thân bài block JSON sang Markdown sạch để trả về cho MCP Server (/api/mcp) */
export function articleToMarkdown(article: Article, siteUrl: string): string {
  const lines: string[] = [
    `# ${article.title}`,
    "",
    `> ${article.sapo}`,
    "",
    `- Chuyên mục: ${article.category.name}`,
    `- Tác giả: ${article.author.name}`,
    `- Xuất bản: ${formatExactDateTime(article.published_at)}`,
    `- Nguồn: ${siteUrl.replace(/\/$/, "")}/${article.category.slug}/${article.slug}`,
    "",
  ];

  for (const block of article.body) {
    lines.push(...blockToMarkdown(block), "");
  }

  lines.push(
    "---",
    "_Miễn trừ trách nhiệm: Thông tin mang tính tham khảo, không phải khuyến nghị đầu tư._"
  );
  return lines.join("\n").trim();
}

function blockToMarkdown(block: ArticleBlock): string[] {
  switch (block.type) {
    case "paragraph":
      return [block.text];
    case "heading":
      return [`${"#".repeat(block.level)} ${block.text}`];
    case "quote":
      return [
        `> ${block.text}`,
        ...(block.attribution ? [`> — ${block.attribution}`] : []),
      ];
    case "list":
      return block.items.map((item, idx) => (block.ordered ? `${idx + 1}. ${item}` : `- ${item}`));
    case "table": {
      const header = `| ${block.headers.join(" | ")} |`;
      const sep = `| ${block.headers.map(() => "---").join(" | ")} |`;
      const body = block.rows.map((r) => `| ${r.join(" | ")} |`);
      return [...(block.caption ? [`**${block.caption}**`] : []), header, sep, ...body];
    }
    case "image":
      return [`![${block.alt}](${block.url})`, `*${block.caption} (Nguồn: ${block.credit})*`];
    case "mcp_embed":
      return [
        `[Khối dữ liệu MCP: ${block.title ?? block.toolName} · tham số ${JSON.stringify(block.params)}]`,
      ];
    default:
      return [];
  }
}
