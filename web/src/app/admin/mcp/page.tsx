import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { McpAdminClient } from "@/components/admin/McpAdminClient";
import { canManageMcp, getAdminSession } from "@/lib/auth";
import { listMcpCallLogs, listMcpTools } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function AdminMcpPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!canManageMcp(session.role)) redirect("/admin");

  const [tools, logs] = await Promise.all([listMcpTools(), listMcpCallLogs(50)]);

  return (
    <AdminShell session={session}>
      <div className="pb-5 mb-6 border-b border-ink">
        <div className="kicker">Tích hợp chiều vào · MCP Client (Cloudflare Worker)</div>
        <h1 className="font-serif text-[32px] font-bold text-ink mt-1 mb-1">
          Quản trị MCP Hội Quán Trading
        </h1>
        <p className="text-[14px] text-ink-2 m-0 max-w-[75ch]">
          URL chứa token MCP chỉ nằm trong secret của Cloudflare Worker (<code>HQT_MCP_URL</code>),
          không bao giờ xuất hiện trên trình duyệt hay mã nguồn web.
        </p>
      </div>

      <McpAdminClient initialTools={tools} initialLogs={logs} />
    </AdminShell>
  );
}
