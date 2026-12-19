import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { getAdminSession } from "@/lib/auth";
import { formatExactDateTime } from "@/lib/format";
import {
  listAllArticlesForAdmin,
  listMcpCallLogs,
  listMcpTools,
} from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  const [articles, tools, logs] = await Promise.all([
    listAllArticlesForAdmin(),
    listMcpTools(),
    listMcpCallLogs(8),
  ]);

  const counts = {
    published: articles.filter((a) => a.status === "published").length,
    review: articles.filter((a) => a.status === "review").length,
    scheduled: articles.filter((a) => a.status === "scheduled").length,
    draft: articles.filter((a) => a.status === "draft").length,
  };

  const enabledTools = tools.filter((t) => t.enabled).length;
  const brokenTools = tools.filter(
    (t) => t.circuit_open_until && Date.parse(t.circuit_open_until) > Date.now()
  ).length;

  return (
    <AdminShell session={session}>
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-5 border-b border-ink">
        <div>
          <div className="kicker">Bảng điều hành</div>
          <h1 className="font-serif text-[32px] font-bold text-ink mt-1 mb-0">
            Tổng quan tòa soạn & MCP
          </h1>
        </div>
        <div className="flex gap-3">
          <Link
            href="/admin/bai-viet/moi"
            className="border border-ink bg-ink text-paper px-4 py-2 text-[14px] font-medium no-underline rounded-[2px] hover:bg-accent hover:border-accent"
          >
            Soạn bài mới
          </Link>
          {session.role === "admin" && (
            <Link
              href="/admin/mcp"
              className="border border-ink px-4 py-2 text-[14px] font-medium text-ink no-underline rounded-[2px] hover:bg-paper-alt"
            >
              Cấu hình MCP
            </Link>
          )}
        </div>
      </div>

      {/* Số liệu tóm tắt */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-6 border-b border-rule tabular">
        <div>
          <div className="text-[12px] uppercase tracking-[0.05em] text-ink-2">Đã xuất bản</div>
          <div className="font-serif text-[32px] font-bold text-ink mt-1">{counts.published}</div>
        </div>
        <div>
          <div className="text-[12px] uppercase tracking-[0.05em] text-ink-2">Chờ duyệt (review)</div>
          <div className="font-serif text-[32px] font-bold text-accent mt-1">{counts.review}</div>
        </div>
        <div>
          <div className="text-[12px] uppercase tracking-[0.05em] text-ink-2">Hẹn giờ / Nháp</div>
          <div className="font-serif text-[32px] font-bold text-ink mt-1">
            {counts.scheduled} / {counts.draft}
          </div>
        </div>
        <div>
          <div className="text-[12px] uppercase tracking-[0.05em] text-ink-2">MCP Tool đang bật</div>
          <div className="font-serif text-[32px] font-bold text-ink mt-1">
            {enabledTools} / {tools.length}
          </div>
          {brokenTools > 0 && (
            <div className="text-[12px] text-down mt-0.5">{brokenTools} tool đang tạm ngắt</div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-6">
        {/* Bài chờ duyệt hoặc mới sửa */}
        <section className="lg:col-span-7">
          <div className="flex items-baseline justify-between pb-2 border-b border-ink">
            <h2 className="font-serif text-[20px] font-bold m-0">Bài viết gần đây</h2>
            <Link href="/admin/bai-viet" className="text-[13px] text-accent no-underline hover:underline">
              Quản lý toàn bộ →
            </Link>
          </div>
          <div className="divide-y divide-rule">
            {articles.slice(0, 6).map((a) => (
              <div key={a.id} className="py-3 flex items-start justify-between gap-4">
                <div>
                  <div className="text-[12px] text-ink-2">
                    <span className="uppercase font-semibold text-accent">{a.status}</span>
                    {a.source === "mcp_import" && <span> · Nhập từ MCP</span>}
                    <span> · {a.category.name}</span>
                  </div>
                  <Link
                    href={`/admin/bai-viet/${a.id}`}
                    className="font-serif text-[17px] font-bold text-ink headline-link block mt-0.5"
                  >
                    {a.title}
                  </Link>
                </div>
                <span className="text-[12px] text-ink-2 tabular whitespace-nowrap">
                  {formatExactDateTime(a.updated_at)}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Nhật ký gọi MCP gần nhất */}
        <section className="lg:col-span-5">
          <div className="flex items-baseline justify-between pb-2 border-b border-ink">
            <h2 className="font-serif text-[20px] font-bold m-0">Nhật ký MCP gần nhất</h2>
            {session.role === "admin" && (
              <Link href="/admin/mcp" className="text-[13px] text-accent no-underline hover:underline">
                Xem chi tiết →
              </Link>
            )}
          </div>
          <table className="w-full border-collapse text-[13px] tabular mt-2">
            <thead>
              <tr className="border-b border-rule text-left text-[11px] uppercase text-ink-2">
                <th className="py-2 pr-2">Tool</th>
                <th className="py-2 px-2">Trạng thái</th>
                <th className="py-2 px-2 text-right">Độ trễ</th>
                <th className="py-2 pl-2 text-right">Thời điểm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-2 font-mono text-[12px]">{log.tool_name}</td>
                  <td
                    className={`py-2 px-2 font-medium ${
                      log.status === "ok" ? "text-up" : "text-down"
                    }`}
                  >
                    {log.status}
                  </td>
                  <td className="py-2 px-2 text-right text-ink-2">{log.latency_ms} ms</td>
                  <td className="py-2 pl-2 text-right text-ink-2">
                    {formatExactDateTime(log.created_at).split(",")[0]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </AdminShell>
  );
}
