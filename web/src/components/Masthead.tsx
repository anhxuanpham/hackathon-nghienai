import Link from "next/link";
import { formatVietnameseHeaderDate } from "@/lib/format";
import type { Category } from "@/lib/types";

interface MastheadProps {
  categories: Category[];
  activeSlug?: string;
}

export function Masthead({ categories, activeSlug }: MastheadProps) {
  const todayLabel = formatVietnameseHeaderDate();

  return (
    <header className="border-b border-rule bg-paper">
      {/* Dòng ấn phẩm trên cùng */}
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        {/* Dòng ấn phẩm trên cùng + logo đối tác MEXC Foundation × Nghiên AI */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule py-2.5 text-[13px] text-ink-2">
          <div className="flex flex-wrap items-center gap-3 tabular">
            <Link href="/" className="inline-flex items-center no-underline" aria-label="MEXC Foundation × Nghiên AI">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/mexc-nghienai.png"
                alt="MEXC Foundation × Nghiên AI"
                className="h-5 sm:h-6 w-auto object-contain mix-blend-multiply"
              />
            </Link>
            <span className="hidden md:inline text-rule" aria-hidden="true">|</span>
            <span className="hidden md:inline">{todayLabel}</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/thi-truong" className="hover:underline underline-offset-4">
              Bảng giá MCP
            </Link>
            <Link href="/tim-kiem" className="hover:underline underline-offset-4">
              Tìm kiếm
            </Link>
            <Link href="/rss.xml" className="hover:underline underline-offset-4">
              RSS
            </Link>
            <Link href="/admin" className="hover:underline underline-offset-4 text-accent font-medium">
              Tòa soạn
            </Link>
          </div>
        </div>

        {/* Masthead chính theo nhịp typography mẫu #s1 (Newsreader upright + italic accent) */}
        <div className="py-6 sm:py-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <Link href="/" className="inline-block no-underline text-left group">
            <div className="text-[14px] sm:text-[15px] font-medium text-ink-2 mb-2">
              Hội Quán × SGC · MXV
            </div>
            <div className="masthead-title">
              <span>Hội Quán</span>
              <span className="masthead-title-mark">Trading</span>
            </div>
            <p className="mt-2.5 mb-0 text-[15px] sm:text-[16px] leading-snug tracking-[-0.01em] text-ink-2">
              Bản tin Hàng hóa Phái sinh · Dữ liệu thị trường chuẩn hóa qua MCP
            </p>
          </Link>

          <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2 tabular sm:pb-1">
            <span className="border border-rule px-2.5 py-1 bg-paper-alt/60 text-ink">
              Liên thông MXV
            </span>
            <span className="border border-rule px-2.5 py-1 bg-paper-alt/60 text-ink">
              Snapshot 5 phút
            </span>
            <span className="border border-rule px-2.5 py-1 bg-paper-alt/60 text-ink">
              GMT+7
            </span>
          </div>
        </div>

        {/* Đường kẻ đôi chuẩn báo in */}
        <div className="editorial-double-rule" />

        {/* Thanh chuyên mục */}
        <nav aria-label="Chuyên mục chính" className="overflow-x-auto">
          <ul className="flex items-center justify-start gap-5 sm:gap-7 py-3 text-[14px] font-medium whitespace-nowrap list-none m-0 p-0">
            <li>
              <Link
                href="/"
                className={`no-underline hover:underline underline-offset-4 decoration-accent ${
                  activeSlug === "home" ? "text-accent font-semibold underline" : "text-ink"
                }`}
              >
                Trang nhất
              </Link>
            </li>
            <li>
              <Link
                href="/thi-truong"
                className={`no-underline hover:underline underline-offset-4 decoration-accent ${
                  activeSlug === "thi-truong" ? "text-accent font-semibold underline" : "text-ink"
                }`}
              >
                Bảng giá thị trường
              </Link>
            </li>
            {categories.map((cat) => (
              <li key={cat.id}>
                <Link
                  href={`/${cat.slug}`}
                  className={`no-underline hover:underline underline-offset-4 decoration-accent ${
                    activeSlug === cat.slug ? "text-accent font-semibold underline" : "text-ink"
                  }`}
                >
                  {cat.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
