import Link from "next/link";
import { formatExactTime, formatNumber, formatPriceChange } from "@/lib/format";
import type { MarketCommodityQuote, MxvIndexData } from "@/lib/types";

interface MarketTickerStripProps {
  mxvIndex: { data: MxvIndexData; fetchedAt: string } | null;
  quotes: { data: MarketCommodityQuote[]; fetchedAt: string; source: string } | null;
}

/**
 * Dải giá đầu trang kiểu terminal:
 * - Tĩnh, dạng bảng (KHÔNG chữ chạy marquee, KHÔNG hiệu ứng số đếm)
 * - Ghi rõ giờ cập nhật chính xác (HH:mm) và nguồn MCP
 * - Màu xanh/đỏ CHỈ xuất hiện trên số liệu thay đổi, luôn kèm ▲/+ và ▼/−
 */
export function MarketTickerStrip({ mxvIndex, quotes }: MarketTickerStripProps) {
  if (!mxvIndex && !quotes) return null;

  const headlineSymbols = ["CLEF27", "BRNF27", "LRCH27", "ZSEF27", "SIEH27"];
  const picked = (quotes?.data ?? []).filter((q) => headlineSymbols.includes(q.symbol));
  const updatedTime = formatExactTime(quotes?.fetchedAt ?? mxvIndex?.fetchedAt);

  return (
    <section
      aria-label="Dải số liệu thị trường hàng hóa từ MCP"
      className="border-b border-rule bg-paper-alt/60"
    >
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-rule text-[12px] text-ink-2">
          <div className="flex flex-wrap items-center gap-3 tabular">
            <span className="font-semibold uppercase tracking-[0.06em] text-ink">
              Số liệu MXV
            </span>
            <span>Cập nhật lúc {updatedTime}</span>
            <span aria-hidden="true">·</span>
            <span>Nguồn: {quotes?.source ?? mxvIndex?.data.source ?? "MCP Hội Quán"}</span>
          </div>
          <Link
            href="/thi-truong"
            className="text-accent font-medium no-underline hover:underline underline-offset-4"
          >
            Xem bảng giá đầy đủ →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px] tabular">
            <tbody>
              <tr className="divide-x divide-rule">
                {mxvIndex && (
                  <td className="pr-4 py-1 whitespace-nowrap">
                    <div className="text-[11px] uppercase tracking-[0.05em] text-ink-2">
                      MXV-Index
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-semibold text-ink">
                        {formatNumber(mxvIndex.data.value, 2)}
                      </span>
                      <ChangeSpan change={mxvIndex.data.change} pct={mxvIndex.data.changePct} />
                    </div>
                  </td>
                )}
                {picked.map((q) => (
                  <td key={q.symbol} className="px-4 py-1 whitespace-nowrap">
                    <div className="text-[11px] text-ink-2">
                      <span className="font-semibold text-ink">{q.name}</span>{" "}
                      <span>({q.symbol})</span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-semibold text-ink">
                        {formatNumber(q.price, q.price >= 1000 ? 1 : 2)}
                      </span>
                      <ChangeSpan change={q.change} pct={q.changePct} compact />
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function ChangeSpan({
  change,
  pct,
  compact = false,
}: {
  change: number;
  pct: number;
  compact?: boolean;
}) {
  const { direction, text } = formatPriceChange(change, pct);
  const compactText =
    direction === "up"
      ? `▲ +${formatNumber(pct, 2)}%`
      : direction === "down"
        ? `▼ −${formatNumber(Math.abs(pct), 2)}%`
        : "0.00%";
  const cls =
    direction === "up" ? "price-up" : direction === "down" ? "price-down" : "text-ink-2";

  return <span className={`${cls} font-medium`}>{compact ? compactText : text}</span>;
}
