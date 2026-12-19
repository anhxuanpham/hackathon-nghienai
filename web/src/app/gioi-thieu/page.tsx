import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/Footer";
import { Masthead } from "@/components/Masthead";
import { listAuthors, listCategories } from "@/lib/repository";

export const metadata: Metadata = {
  title: "Giới thiệu & Ban biên tập",
  description: "Thông tin về trang tin tức hàng hóa phái sinh Hội Quán Trading và quy trình dữ liệu MCP.",
};

export default async function AboutPage() {
  const [categories, authors] = await Promise.all([listCategories(), listAuthors()]);

  return (
    <div className="min-h-screen flex flex-col">
      <Masthead categories={categories} />

      <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-8 flex-1">
        <div className="article-prose">
          <div className="kicker">Về ấn phẩm</div>
          <h1 className="font-serif text-[36px] font-bold leading-tight text-ink mt-1 mb-4">
            Giới thiệu Hội Quán Trading
          </h1>

          <p>
            <strong>Hội Quán Trading</strong> là trang thông tin và phân tích chuyên sâu về thị
            trường hàng hóa phái sinh liên thông Sở Giao dịch Hàng hóa Việt Nam (MXV), phục vụ nhà
            đầu tư và doanh nghiệp xuất nhập khẩu tại Việt Nam.
          </p>

          <h2>Nguyên tắc biên tập & tích hợp MCP</h2>
          <ul>
            <li>
              <strong>Nội dung do người biên tập kiểm chứng:</strong> Mọi bài viết, kể cả bản nháp
              nhập từ hệ thống dữ liệu MCP của Hội Quán, đều bắt buộc qua trạng thái{" "}
              <code>review</code> và được biên tập viên rà soát trước khi xuất bản. Hệ thống không
              tự sinh và tự đăng bài.
            </li>
            <li>
              <strong>Dữ liệu tách lớp bằng snapshot:</strong> Trình duyệt độc giả không bao giờ
              gọi trực tiếp vào máy chủ MCP. Một Cloudflare Worker đồng bộ theo lịch 5 phút/lần vào
              cơ sở dữ liệu Supabase, giúp trang tải nhanh trên mạng di động và vẫn hiển thị bản ghi
              gần nhất khi kết nối nguồn gián đoạn.
            </li>
            <li>
              <strong>Minh bạch thời gian & nguồn:</strong> Mọi bài viết và bảng giá đều ghi giờ
              chính xác theo múi giờ Việt Nam (GMT+7) cùng nguồn dữ liệu rõ ràng.
            </li>
            <li>
              <strong>Cổng MCP chỉ đọc (/api/mcp):</strong> Cung cấp giao diện chuẩn Model Context
              Protocol cho các công cụ tra cứu AI đọc bài viết đã xuất bản dưới dạng Markdown thông
              qua API key được kiểm soát giới hạn truy cập.
            </li>
          </ul>

          <h2>Đội ngũ biên tập</h2>
          <div className="divide-y divide-rule border-y border-rule my-5">
            {authors.map((a) => (
              <div key={a.id} className="py-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link
                    href={`/tac-gia/${a.slug}`}
                    className="font-serif text-[20px] font-bold text-ink headline-link"
                  >
                    {a.name}
                  </Link>
                  <span className="text-[13px] text-ink-2">{a.title}</span>
                </div>
                <p className="text-[15px] text-ink-2 mt-1 mb-0">{a.bio}</p>
              </div>
            ))}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
