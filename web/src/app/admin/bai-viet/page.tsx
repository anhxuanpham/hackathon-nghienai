import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { getAdminSession } from "@/lib/auth";
import { formatExactDateTime } from "@/lib/format";
import { listAllArticlesForAdmin } from "@/lib/repository";

export const dynamic = "force-dynamic";

interface AdminArticlesPageProps {
  searchParams: Promise<{ trang_thai?: string }>;
}

const STATUS_TABS = [
  { key: "", label: "Tất cả" },
  { key: "review", label: "Chờ duyệt (review)" },
  { key: "published", label: "Đã xuất bản" },
  { key: "scheduled", label: "Hẹn giờ" },
  { key: "draft", label: "Nháp" },
  { key: "archived", label: "Lưu trữ" },
];

export default async function AdminArticlesPage({ searchParams }: AdminArticlesPageProps) {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  const sp = await searchParams;
  const statusFilter = sp.trang_thai ?? "";
  const all = await listAllArticlesForAdmin();
  const filtered = statusFilter ? all.filter((a) => a.status === statusFilter) : all;

  return (
    <AdminShell session={session}>
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-5 border-b border-ink">
        <div>
          <div className="kicker">Biên tập nội dung</div>
          <h1 className="font-serif text-[32px] font-bold text-ink mt-1 mb-0">
            Quản lý bài viết ({filtered.length})
          </h1>
        </div>
        <Link
          href="/admin/bai-viet/moi"
          className="border border-ink bg-ink text-paper px-4 py-2 text-[14px] font-medium no-underline rounded-[2px] hover:bg-accent hover:border-accent"
        >
          Soạn bài mới
        </Link>
      </div>

      {/* Bộ lọc trạng thái */}
      <div className="flex flex-wrap gap-4 py-3 border-b border-rule text-[14px]">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.key;
          const count = tab.key ? all.filter((a) => a.status === tab.key).length : all.length;
          return (
            <Link
              key={tab.key || "all"}
              href={tab.key ? `/admin/bai-viet?trang_thai=${tab.key}` : "/admin/bai-viet"}
              className={`no-underline hover:underline underline-offset-4 ${
                active ? "text-accent font-semibold underline" : "text-ink-2"
              }`}
            >
              {tab.label} ({count})
            </Link>
          );
        })}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[14px]">
          <thead>
            <tr className="border-b border-ink text-left text-[12px] uppercase tracking-[0.05em] text-ink-2">
              <th className="py-2.5 pr-3">Tiêu đề & nguồn</th>
              <th className="py-2.5 px-3">Chuyên mục</th>
              <th className="py-2.5 px-3">Tác giả</th>
              <th className="py-2.5 px-3">Trạng thái</th>
              <th className="py-2.5 px-3">Cập nhật</th>
              <th className="py-2.5 pl-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {filtered.map((a) => (
              <tr key={a.id} className="hover:bg-paper-alt/45">
                <td className="py-3 pr-3 max-w-[440px]">
                  <Link
                    href={`/admin/bai-viet/${a.id}`}
                    className="font-serif text-[17px] font-bold text-ink headline-link"
                  >
                    {a.title}
                  </Link>
                  <div className="text-[12px] text-ink-2 mt-0.5">
                    {a.source === "mcp_import" ? "Nguồn: MCP Import (cần duyệt)" : "Nguồn: Biên tập"}
                    {a.is_featured ? " · Tin chính Trang nhất" : ""}
                  </div>
                </td>
                <td className="py-3 px-3 whitespace-nowrap">{a.category.name}</td>
                <td className="py-3 px-3 whitespace-nowrap text-ink-2">{a.author.name}</td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <span
                    className={`uppercase text-[12px] font-semibold ${
                      a.status === "published"
                        ? "text-up"
                        : a.status === "review"
                          ? "text-accent"
                          : "text-ink-2"
                    }`}
                  >
                    {a.status}
                  </span>
                </td>
                <td className="py-3 px-3 whitespace-nowrap text-[13px] text-ink-2 tabular">
                  {formatExactDateTime(a.updated_at)}
                </td>
                <td className="py-3 pl-3 text-right whitespace-nowrap space-x-3 text-[13px]">
                  <Link
                    href={`/admin/bai-viet/${a.id}`}
                    className="text-accent font-medium hover:underline underline-offset-4"
                  >
                    Sửa / Duyệt
                  </Link>
                  {a.status === "published" && (
                    <Link
                      href={`/${a.category.slug}/${a.slug}`}
                      className="text-ink-2 hover:underline underline-offset-4"
                    >
                      Xem bài
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
