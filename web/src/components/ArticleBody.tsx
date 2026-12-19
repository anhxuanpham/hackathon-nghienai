import { formatExactTime, formatNumber, formatPriceChange } from "@/lib/format";
import { getSnapshotForEmbed } from "@/lib/repository";
import { sanitizePlainText, sanitizeSafeUrl } from "@/lib/sanitize";
import type { ArticleBlock, MarketCommodityQuote } from "@/lib/types";

interface ArticleBodyProps {
  blocks: ArticleBlock[];
}

/**
 * Render thân bài từ JSON block.
 * Bảo mật: KHÔNG dùng dangerouslySetInnerHTML; mọi chuỗi từ MCP đều qua sanitizePlainText.
 */
export async function ArticleBody({ blocks }: ArticleBodyProps) {
  return (
    <div className="article-prose">
      {await Promise.all(
        blocks.map(async (block, index) => {
          switch (block.type) {
            case "paragraph":
              return <p key={index}>{block.text}</p>;

            case "heading":
              return block.level === 2 ? (
                <h2 key={index}>{block.text}</h2>
              ) : (
                <h3 key={index}>{block.text}</h3>
              );

            case "quote":
              return (
                <figure key={index} className="my-6">
                  <blockquote>“{block.text}”</blockquote>
                  {block.attribution && (
                    <figcaption className="pl-5 text-[14px] text-ink-2">
                      — {block.attribution}
                    </figcaption>
                  )}
                </figure>
              );

            case "list":
              return block.ordered ? (
                <ol key={index}>
                  {block.items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ol>
              ) : (
                <ul key={index}>
                  {block.items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              );

            case "table":
              return (
                <figure key={index} className="my-7">
                  {block.caption && (
                    <figcaption className="text-[14px] font-semibold text-ink mb-2">
                      {block.caption}
                    </figcaption>
                  )}
                  <div className="overflow-x-auto border-y border-rule">
                    <table className="w-full border-collapse text-[14px] tabular">
                      <thead>
                        <tr className="border-b border-ink text-left text-[12px] uppercase tracking-[0.04em] text-ink-2">
                          {block.headers.map((h, i) => (
                            <th key={i} className="py-2 pr-3 font-semibold">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {block.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="py-2 pr-3 text-ink">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </figure>
              );

            case "image": {
              const safeUrl = sanitizeSafeUrl(block.url);
              if (!safeUrl) return null;
              return (
                <figure key={index} className="my-7">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={safeUrl}
                    alt={block.alt}
                    className="w-full h-auto border border-rule block"
                  />
                  <figcaption className="mt-2 text-[14px] leading-snug text-ink-2">
                    <span>{block.caption}</span>{" "}
                    <span className="text-ink-2/80">Nguồn: {block.credit}</span>
                  </figcaption>
                </figure>
              );
            }

            case "mcp_embed":
              return (
                <McpEmbedBlock
                  key={index}
                  toolName={block.toolName}
                  params={block.params}
                  title={block.title}
                />
              );

            default:
              return null;
          }
        })
      )}
    </div>
  );
}

async function McpEmbedBlock({
  toolName,
  params,
  title,
}: {
  toolName: string;
  params: Record<string, unknown>;
  title?: string;
}) {
  const snapshot = await getSnapshotForEmbed(toolName, params);

  if (!snapshot) {
    return (
      <aside className="my-7 border-y border-rule bg-paper-alt/50 py-3 px-4 text-[14px] text-ink-2">
        <div className="kicker mb-1">Dữ liệu MCP</div>
        <p className="m-0">
          Khối dữ liệu <code>{toolName}</code> chưa có snapshot khả dụng.
        </p>
      </aside>
    );
  }

  const data = snapshot.payload.data;
  const isQuote =
    snapshot.payload.kind === "structured" &&
    typeof data === "object" &&
    data !== null &&
    "symbol" in data &&
    "price" in data;

  if (isQuote) {
    const q = data as MarketCommodityQuote;
    const delta = formatPriceChange(q.change, q.changePct);
    const deltaClass =
      delta.direction === "up"
        ? "price-up"
        : delta.direction === "down"
          ? "price-down"
          : "text-ink-2";

    return (
      <aside className="my-7 border-y-2 border-ink bg-paper-alt/55 px-4 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-rule">
          <div>
            <div className="kicker">Dữ liệu MCP · {sanitizePlainText(q.exchange)}</div>
            <div className="font-serif text-[19px] font-bold text-ink mt-0.5">
              {title ?? `${sanitizePlainText(q.name)} (${sanitizePlainText(q.symbol)})`}
            </div>
          </div>
          <div className="text-[12px] text-ink-2 tabular">
            Cập nhật lúc {formatExactTime(snapshot.fetched_at)}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 tabular text-[14px]">
          <div>
            <div className="text-[12px] text-ink-2">Giá gần nhất</div>
            <div className="text-[20px] font-bold text-ink">
              {formatNumber(q.price, q.price >= 1000 ? 1 : 2)}
            </div>
            <div className="text-[12px] text-ink-2">{sanitizePlainText(q.unit)}</div>
          </div>
          <div>
            <div className="text-[12px] text-ink-2">Biến động</div>
            <div className={`text-[15px] font-semibold mt-1 ${deltaClass}`}>{delta.text}</div>
          </div>
          <div>
            <div className="text-[12px] text-ink-2">Mở / Cao / Thấp</div>
            <div className="text-ink mt-1">
              {formatNumber(q.open, 2)} · {formatNumber(q.high, 2)} · {formatNumber(q.low, 2)}
            </div>
          </div>
          <div>
            <div className="text-[12px] text-ink-2">Khối lượng / Kỳ hạn</div>
            <div className="text-ink mt-1">
              {new Intl.NumberFormat("vi-VN").format(q.volume)} ·{" "}
              {sanitizePlainText(q.contractMonth)}
            </div>
          </div>
        </div>

        <p className="mt-3 mb-0 pt-2 border-t border-rule text-[12px] text-ink-2">
          Nguồn: Snapshot MCP Hội Quán Trading (tool <code>{toolName}</code>). Thông tin mang tính
          tham khảo, không phải khuyến nghị đầu tư.
        </p>
      </aside>
    );
  }

  // Fallback hiển thị text thuần an toàn khi payload chỉ có content text hoặc cấu trúc khác
  const plain = sanitizePlainText(
    snapshot.payload.kind === "text" ? data : JSON.stringify(data, null, 2),
    2000
  );

  return (
    <aside className="my-7 border-y border-ink bg-paper-alt/50 px-4 py-3.5 text-[14px]">
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <span className="kicker">{title ?? `Dữ liệu MCP: ${toolName}`}</span>
        <span className="text-[12px] text-ink-2 tabular">
          Cập nhật lúc {formatExactTime(snapshot.fetched_at)}
        </span>
      </div>
      <pre className="m-0 whitespace-pre-wrap font-sans text-[14px] leading-relaxed text-ink">
        {plain}
      </pre>
    </aside>
  );
}
