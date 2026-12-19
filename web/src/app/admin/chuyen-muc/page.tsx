import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { CategoryManagerClient } from "@/components/admin/ResourceManagersClient";
import { canPublish, getAdminSession } from "@/lib/auth";
import { listCategories } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  const categories = await listCategories();

  return (
    <AdminShell session={session}>
      <div className="pb-5 mb-6 border-b border-ink">
        <div className="kicker">Cấu trúc ấn phẩm</div>
        <h1 className="font-serif text-[32px] font-bold text-ink mt-1 mb-0">Quản lý chuyên mục</h1>
      </div>
      <CategoryManagerClient initialCategories={categories} canEdit={canPublish(session.role)} />
    </AdminShell>
  );
}
