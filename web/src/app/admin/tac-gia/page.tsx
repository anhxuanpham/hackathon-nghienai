import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { getAdminSession } from "@/lib/auth";
import { listAuthors } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function AdminAuthorsPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  const authors = await listAuthors();

  return (
    <AdminShell session={session}>
      <div className="pb-5 mb-6 border-b border-ink">
        <div className="kicker">Nhân sự & Phân quyền Supabase Auth</div>
        <h1 className="font-serif text-[32px] font-bold text-ink mt-1 mb-0">
          Danh sách tác giả & vai trò
        </h1>
        <p className="text-[14px] text-ink-2 mt-1 mb-0">
          Ma trận phân quyền: <strong>author</strong> (viết nháp, gửi duyệt) ·{" "}
          <strong>editor</strong> (duyệt, hẹn giờ, xuất bản) · <strong>admin</strong> (toàn quyền
          bao gồm cấu hình MCP và API Key).
        </p>
      </div>

      <table className="w-full border-collapse text-[14px]">
        <thead>
          <tr className="border-b border-ink text-left text-[12px] uppercase text-ink-2">
            <th className="py-2.5 pr-3">Tác giả</th>
            <th className="py-2.5 px-3">Chức danh</th>
            <th className="py-2.5 px-3">Vai trò</th>
            <th className="py-2.5 px-3">Tiểu sử</th>
            <th className="py-2.5 pl-3 text-right">Trang công khai</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {authors.map((a) => (
            <tr key={a.id}>
              <td className="py-3 pr-3 font-semibold whitespace-nowrap">{a.name}</td>
              <td className="py-3 px-3 text-ink-2 whitespace-nowrap">{a.title}</td>
              <td className="py-3 px-3 uppercase text-[12px] font-semibold text-accent">
                {a.role}
              </td>
              <td className="py-3 px-3 text-ink-2">{a.bio}</td>
              <td className="py-3 pl-3 text-right whitespace-nowrap">
                <Link
                  href={`/tac-gia/${a.slug}`}
                  className="text-ink hover:underline underline-offset-4"
                >
                  /tac-gia/{a.slug}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </AdminShell>
  );
}
