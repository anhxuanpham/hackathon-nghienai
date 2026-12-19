import Link from "next/link";
import { formatExactDateTime } from "@/lib/format";
import type { Article } from "@/lib/types";

interface ArticleListItemProps {
  article: Article;
  showSapo?: boolean;
  compact?: boolean;
}

/**
 * Mục tin chuẩn báo chí: không khung card bo góc, không đổ bóng — chỉ phân tách bằng đường kẻ 1px và cỡ chữ.
 */
export function ArticleListItem({
  article,
  showSapo = true,
  compact = false,
}: ArticleListItemProps) {
  const href = `/${article.category.slug}/${article.slug}`;

  return (
    <article className={compact ? "py-3" : "py-4"}>
      <div className="flex items-center gap-2 text-[12px]">
        <Link href={`/${article.category.slug}`} className="kicker no-underline hover:underline">
          {article.category.name}
        </Link>
        <span className="text-ink-2" aria-hidden="true">
          ·
        </span>
        <time
          dateTime={article.published_at ?? article.updated_at}
          className="text-ink-2 tabular"
        >
          {formatExactDateTime(article.published_at)}
        </time>
      </div>

      <h3
        className={`font-serif font-bold leading-snug text-ink mt-1.5 mb-0 ${
          compact ? "text-[18px]" : "text-[22px]"
        }`}
      >
        <Link href={href} className="headline-link">
          {article.title}
        </Link>
      </h3>

      {showSapo && (
        <p className="mt-2 mb-0 text-[15px] leading-relaxed text-ink-2 line-clamp-3">
          {article.sapo}
        </p>
      )}

      {!compact && (
        <div className="mt-2 text-[13px] text-ink-2">
          <span>Bởi </span>
          <Link
            href={`/tac-gia/${article.author.slug}`}
            className="text-ink hover:underline underline-offset-2"
          >
            {article.author.name}
          </Link>
        </div>
      )}
    </article>
  );
}
