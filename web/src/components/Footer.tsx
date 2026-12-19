import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-14 border-t-2 border-ink bg-paper">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-8">
        {/* Miễn trừ trách nhiệm bắt buộc trên mọi trang có dữ liệu thị trường */}
        <div className="pb-6 mb-6 border-b border-rule text-[13px] leading-relaxed text-ink-2">
          <strong className="text-ink font-semibold">Miễn trừ trách nhiệm:</strong> Mọi tin tức,
          phân tích và số liệu thị trường hàng hóa phái sinh hiển thị trên Hội Quán Trading (bao
          gồm dữ liệu đồng bộ từ hệ thống MCP) chỉ mang tính thông tin tham khảo, không cấu thành
          khuyến nghị đầu tư hay cam kết lợi nhuận. Giao dịch hàng hóa phái sinh có đòn bẩy và tiềm
          ẩn rủi ro tài chính cao.
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 text-[14px]">
          <div className="md:col-span-5">
            <div className="font-serif text-[22px] font-bold text-ink">Hội Quán Trading</div>
            <div className="mt-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/mexc-nghienai.png"
                alt="MEXC Foundation × Nghiên AI"
                className="h-5 w-auto object-contain mix-blend-multiply"
              />
            </div>
            <p className="mt-2.5 text-ink-2 leading-relaxed max-w-[44ch]">
              Bản tin hàng hóa phái sinh liên thông MXV. Nội dung do ban biên tập kiểm chứng; dữ
              liệu thị trường đồng bộ theo lịch từ MCP Hội Quán qua lớp snapshot độc lập.
            </p>
          </div>

          <div className="md:col-span-3">
            <div className="kicker mb-2">Tòa soạn</div>
            <ul className="space-y-1.5 list-none m-0 p-0 text-ink-2">
              <li>
                <Link href="/gioi-thieu" className="text-ink hover:underline underline-offset-4">
                  Giới thiệu & Ban biên tập
                </Link>
              </li>
              <li>
                <Link
                  href="/mien-tru-trach-nhiem"
                  className="text-ink hover:underline underline-offset-4"
                >
                  Miễn trừ trách nhiệm & Pháp lý
                </Link>
              </li>
              <li>
                <Link href="/thi-truong" className="text-ink hover:underline underline-offset-4">
                  Bảng dữ liệu thị trường MCP
                </Link>
              </li>
              <li>
                <Link href="/tim-kiem" className="text-ink hover:underline underline-offset-4">
                  Tìm kiếm bài viết
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <div className="kicker mb-2">Kết nối & Chuẩn mở</div>
            <ul className="space-y-1.5 list-none m-0 p-0 text-ink-2">
              <li>
                <Link href="/rss.xml" className="text-ink hover:underline underline-offset-4">
                  Nguồn cấp RSS 2.0 (/rss.xml)
                </Link>
              </li>
              <li>
                <Link href="/sitemap.xml" className="text-ink hover:underline underline-offset-4">
                  Sitemap (/sitemap.xml)
                </Link>
              </li>
              <li>
                <Link
                  href="/news-sitemap.xml"
                  className="text-ink hover:underline underline-offset-4"
                >
                  Sitemap tin mới (/news-sitemap.xml)
                </Link>
              </li>
              <li>
                <span className="text-ink">
                  MCP Server chỉ đọc: <code className="text-[13px]">POST /api/mcp</code>
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 pt-4 border-t border-rule flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-2 tabular">
          <span>© 2026 Hội Quán Trading × SGC. Xuất bản tại Việt Nam.</span>
          <span>Múi giờ hiển thị: GMT+7 (Giờ Việt Nam)</span>
        </div>
      </div>
    </footer>
  );
}
