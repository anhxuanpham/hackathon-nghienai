import { formatExactTime, formatNumber, formatPriceChange } from "@/lib/format";
import type { MarketCommodityQuote } from "@/lib/types";

interface MarketDataTableProps {
  title: string;
  subtitle?: string;
  quotes: MarketCommodityQuote[];
  fetchedAt: string;
  source?: string;
}

export function MarketDataTable({
  title,
  subtitle,
  quotes,
  fetchedAt,
  source = "MCP Hội Quán Trading (Snapshot MXV)",
}: MarketDataTableProps) {
  return (
    <section className="py-5 border-t border-ink">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h2 className="font-serif text-[22px] font-bold text-ink m-0">{title}</h2>
          {subtitle && <p className="text-[14px] text-ink-2 mt-0.5 mb-0">{subtitle}</p>}
        </div>
        <div className="text-[13px] text-ink-2 tabular">
          Cập nhật lúc {formatExactTime(fetchedAt)} · Nguồn: {source}
        </div>
      </div>

      <div className="overflow-x-auto border-y border-rule">
        <table className="w-full border-collapse text-[14px] tabular">
          <thead>
            <tr className="border-b border-ink text-left text-[12px] uppercase tracking-[0.05em] text-ink-2">
              <th className="py-2.5 pr-3 font-semibold">Mặt hàng</th>
              <th className="py-2.5 px-3 font-semibold">Mã / Kỳ hạn</th>
              <th className="py-2.5 px-3 font-semibold">Sở</th>
              <th className="py-2.5 px-3 font-semibold text-right">Giá gần nhất</th>
              <th className="py-2.5 px-3 font-semibold text-right">Thay đổi</th>
              <th className="py-2.5 px-3 font-semibold text-right hidden sm:table-cell">Mở cửa</th>
              <th className="py-2.5 px-3 font-semibold text-right hidden md:table-cell">Cao / Thấp</th>
              <th className="py-2.5 pl-3 font-semibold text-right hidden lg:table-cell">Khối lượng</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {quotes.map((q) => {
              const delta = formatPriceChange(q.change, q.changePct);
              const decimals = q.price >= 1000 ? 1 : q.price < 10 ? 3 : 2;
              const deltaClass =
                delta.direction === "up"
                  ? "price-up"
                  : delta.direction === "down"
                    ? "price-down"
                    : "text-ink-2";

              return (
                <tr key={q.symbol} className="hover:bg-paper-alt/50">
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-ink">{q.name}</div>
                    <div className="text-[12px] text-ink-2">{q.unit}</div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="font-medium text-ink">{q.symbol}</span>
                    <div className="text-[12px] text-ink-2">{q.contractMonth}</div>
                  </td>
                  <td className="py-2.5 px-3 text-ink-2 whitespace-nowrap">{q.exchange}</td>
                  <td className="py-2.5 px-3 text-right font-semibold text-ink whitespace-nowrap">
                    {formatNumber(q.price, decimals)}
                  </td>
                  <td className={`py-2.5 px-3 text-right font-medium whitespace-nowrap ${deltaClass}`}>
                    {delta.text}
                  </td>
                  <td className="py-2.5 px-3 text-right text-ink-2 hidden sm:table-cell whitespace-nowrap">
                    {formatNumber(q.open, decimals)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-ink-2 hidden md:table-cell whitespace-nowrap">
                    {formatNumber(q.high, decimals)} / {formatNumber(q.low, decimals)}
                  </td>
                  <td className="py-2.5 pl-3 text-right text-ink-2 hidden lg:table-cell whitespace-nowrap">
                    {new Intl.NumberFormat("vi-VN").format(q.volume)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
