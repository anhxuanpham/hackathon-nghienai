import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { ApiKeysClient } from "@/components/admin/ApiKeysClient";
import { canManageMcp, getAdminSession } from "@/lib/auth";
import { listApiKeys } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function AdminApiKeysPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!canManageMcp(session.role)) redirect("/admin");

  const apiKeys = await listApiKeys();

  return (
    <AdminShell session={session}>
      <div className="pb-5 mb-6 border-b border-ink">
        <div className="kicker">Tích hợp chiều ra (P4) · MCP Server chỉ đọc</div>
        <h1 className="font-serif text-[32px] font-bold text-ink mt-1 mb-1">
          MCP Server (/api/mcp) & Quản lý API Key
        </h1>
        <p className="text-[14px] text-ink-2 m-0 max-w-[75ch]">
          Endpoint <code>POST /api/mcp</code> theo chuẩn Streamable HTTP (stateless, chỉ đọc bài đã{" "}
          <code>published</code>), cung cấp 4 tool (<code>list_latest</code>,{" "}
          <code>search_articles</code>, <code>get_article</code>, <code>list_categories</code>) và
          resource <code>article://&#123;slug&#125;</code>.
        </p>
      </div>

      <ApiKeysClient initialKeys={apiKeys} />
    </AdminShell>
  );
}
