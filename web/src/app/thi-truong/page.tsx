import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { MarketDataTable } from "@/components/MarketDataTable";
import { Masthead } from "@/components/Masthead";
import { formatExactDateTime, formatNumber, formatPriceChange } from "@/lib/format";
import { getLatestMarketSnapshots, listCategories } from "@/lib/repository";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Bảng giá thị trường hàng hóa phái sinh MXV",
  description:
    "Số liệu tổng hợp chỉ số MXV-Index và bảng giá hợp đồng hàng hóa nhóm Năng lượng, Nông sản, Nguyên liệu công nghiệp và Kim loại từ MCP Hội Quán Trading.",
};

export default async function MarketPage() {
  const [categories, market] = await Promise.all([
    listCategories(),
    getLatestMarketSnapshots(),
  ]);

  const quotes = market.quotes?.data ?? [];
  const fetchedAt = market.quotes?.fetchedAt ?? market.mxvIndex?.fetchedAt ?? new Date().toISOString();
  const source = market.quotes?.source ?? "MCP Hội Quán Trading (Snapshot MXV)";

  const groups: Array<{
    key: "nang-luong" | "nong-san" | "nguyen-lieu" | "kim-loai";
    title: string;
    subtitle: string;
  }> = [
    {
      key: "nang-luong",
      title: "Nhóm Năng lượng",
      subtitle: "Hợp đồng dầu thô WTI, Brent và khí tự nhiên liên thông NYMEX / ICE EU.",
    },
    {
      key: "nguyen-lieu",
      title: "Nhóm Nguyên liệu công nghiệp",
      subtitle: "Cà phê Robusta London, Arabica New York và đường thô 11.",
    },
    {
      key: "nong-san",
      title: "Nhóm Nông sản",
      subtitle: "Đậu tương, ngô và lúa mì giao dịch trên sàn CBOT (Chicago).",
    },
    {
      key: "kim-loai",
      title: "Nhóm Kim loại",
      subtitle: "Bạc, đồng COMEX và bạch kim NYMEX.",
    },
  ];

  const idx = market.mxvIndex?.data;
  const idxDelta = idx ? formatPriceChange(idx.change, idx.changePct) : null;

  return (
    <div className="min-h-screen flex flex-col">
      <Masthead categories={categories} activeSlug="thi-truong" />

      <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-8 flex-1">
        <div className="pb-6 border-b border-ink">
          <div className="kicker">Dữ liệu thị trường MCP</div>
          <h1 className="font-serif text-[32px] sm:text-[42px] font-bold leading-tight text-ink mt-1.5 mb-2">
            Bảng giá hàng hóa phái sinh liên thông MXV
          </h1>
          <p className="text-[16px] text-ink-2 max-w-[68ch] m-0">
            Dữ liệu được Cloudflare Worker đồng bộ theo lịch 5 phút/lần từ MCP Server Hội Quán
            Trading và lưu snapshot tại cơ sở dữ liệu. Trang web luôn hiển thị bản snapshot hợp lệ
            gần nhất kể cả khi kết nối nguồn gián đoạn.
          </p>
          <div className="mt-3 text-[13px] text-ink-2 tabular">
            Snapshot gần nhất: <strong className="text-ink">{formatExactDateTime(fetchedAt)}</strong>{" "}
            · Nguồn: {source}
          </div>
        </div>

        {/* Khối chỉ số MXV-Index */}
        {idx && idxDelta && (
          <section aria-label="Chỉ số MXV-Index" className="py-6 border-b border-rule">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 tabular">
              <div>
                <div className="text-[12px] uppercase tracking-[0.06em] text-ink-2">MXV-Index</div>
                <div className="font-serif text-[30px] font-bold text-ink mt-1">
                  {formatNumber(idx.value, 2)}
                </div>
                <div
                  className={`text-[14px] font-semibold mt-0.5 ${
                    idxDelta.direction === "up"
                      ? "price-up"
                      : idxDelta.direction === "down"
                        ? "price-down"
                        : "text-ink-2"
                  }`}
                >
                  {idxDelta.text}
                </div>
              </div>
              <div>
                <div className="text-[12px] uppercase tracking-[0.06em] text-ink-2">
                  Giá trị giao dịch phiên
                </div>
                <div className="font-serif text-[30px] font-bold text-ink mt-1">
                  {new Intl.NumberFormat("vi-VN").format(idx.sessionValueVndBn)} tỷ
                </div>
                <div className="text-[13px] text-ink-2 mt-0.5">Đồng Việt Nam</div>
              </div>
              <div>
                <div className="text-[12px] uppercase tracking-[0.06em] text-ink-2">
                  Độ rộng thị trường
                </div>
                <div className="text-[16px] font-semibold mt-2 space-x-3">
                  <span className="price-up">▲ {idx.advancers} tăng</span>
                  <span className="price-down">▼ {idx.decliners} giảm</span>
                </div>
                <div className="text-[13px] text-ink-2 mt-1">{idx.unchanged} mặt hàng đứng giá</div>
              </div>
              <div>
                <div className="text-[12px] uppercase tracking-[0.06em] text-ink-2">
                  Trạng thái nguồn MCP
                </div>
                <div className="text-[16px] font-semibold text-ink mt-2">
                  Snapshot hoạt động bình thường
                </div>
                <div className="text-[13px] text-ink-2 mt-1">Chu kỳ làm mới: 5 phút</div>
              </div>
            </div>
          </section>
        )}

        {/* Các bảng theo nhóm mặt hàng */}
        <div className="mt-4 space-y-6">
          {groups.map((g) => {
            const list = quotes.filter((q) => q.group === g.key);
            if (list.length === 0) return null;
            return (
              <MarketDataTable
                key={g.key}
                title={g.title}
                subtitle={g.subtitle}
                quotes={list}
                fetchedAt={fetchedAt}
                source={source}
              />
            );
          })}
        </div>

        <p className="mt-6 text-[13px] text-ink-2 border-t border-rule pt-4">
          Lưu ý: Giá trên đây là dữ liệu tham khảo tổng hợp từ snapshot MCP Hội Quán Trading, có thể
          có độ trễ theo chu kỳ đồng bộ và điều khoản hiển thị của sở giao dịch liên thông; không
          phải khuyến nghị đầu tư.
        </p>
      </main>

      <Footer />
    </div>
  );
}
