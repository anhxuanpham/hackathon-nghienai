import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Masthead } from "@/components/Masthead";
import { listCategories } from "@/lib/repository";

export const metadata: Metadata = {
  title: "Miễn trừ trách nhiệm & Lưu ý pháp lý",
  description: "Tuyên bố miễn trừ khuyến nghị đầu tư và quy định hiển thị dữ liệu thị trường MXV.",
};

export default async function DisclaimerPage() {
  const categories = await listCategories();

  return (
    <div className="min-h-screen flex flex-col">
      <Masthead categories={categories} />

      <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-8 flex-1">
        <div className="article-prose">
          <div className="kicker">Pháp lý & Rủi ro</div>
          <h1 className="font-serif text-[36px] font-bold leading-tight text-ink mt-1 mb-4">
            Miễn trừ trách nhiệm
          </h1>

          <h2>1. Không phải khuyến nghị đầu tư</h2>
          <p>
            Tất cả bài viết, phân tích kỹ thuật, nhận định cung cầu và bảng số liệu giá hàng hóa
            trên Hội Quán Trading được cung cấp duy nhất cho mục đích thông tin và nghiên cứu. Không
            có nội dung nào trên trang cấu thành lời mời chào, tư vấn tài chính hay khuyến nghị mua,
            bán, nắm giữ bất kỳ hợp đồng tương lai hoặc quyền chọn hàng hóa nào.
          </p>

          <h2>2. Rủi ro giao dịch hàng hóa phái sinh</h2>
          <p>
            Giao dịch hàng hóa phái sinh có sử dụng ký quỹ (đòn bẩy) nên mức lỗ có thể vượt quá số
            vốn ký quỹ ban đầu trong các phiên biến động mạnh. Nhà đầu tư tự chịu trách nhiệm hoàn
            toàn trước mọi quyết định giao dịch của mình và nên tham khảo quy chế hiện hành của Sở
            Giao dịch Hàng hóa Việt Nam (MXV) cùng thành viên kinh doanh được cấp phép.
          </p>

          <h2>3. Tính kịp thời của dữ liệu thị trường</h2>
          <p>
            Dữ liệu giá hàng hóa được đồng bộ theo chu kỳ qua snapshot từ hệ thống MCP Hội Quán
            Trading và có thể có độ trễ nhất định so với sổ lệnh khớp trực tiếp trên phần mềm giao
            dịch CQG. Luôn đối chiếu giá thực tế trên hệ thống đặt lệnh trước khi thực thi giao
            dịch.
          </p>

          <h2>4. Ghi chú tuân thủ pháp lý Việt Nam</h2>
          <p>
            Phiên bản hiện tại phục vụ hoạt động cộng đồng và trình diễn kỹ thuật trong khuôn khổ
            workshop. Trước khi vận hành thương mại rộng rãi như trang thông tin điện tử tổng hợp
            tại Việt Nam, đơn vị chủ quản thực hiện rà soát đầy đủ nghĩa vụ cấp phép, tên miền{" "}
            <code>.vn</code> và hạ tầng lưu trữ trong nước theo Nghị định 147/2024/NĐ-CP.
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}
