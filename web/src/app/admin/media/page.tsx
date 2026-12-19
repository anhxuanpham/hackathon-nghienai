import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { MediaManagerClient } from "@/components/admin/ResourceManagersClient";
import { getAdminSession } from "@/lib/auth";
import { listMedia } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function AdminMediaPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  const media = await listMedia();

  return (
    <AdminShell session={session}>
      <div className="pb-5 mb-6 border-b border-ink">
        <div className="kicker">Tài nguyên hình ảnh & biểu đồ</div>
        <h1 className="font-serif text-[32px] font-bold text-ink mt-1 mb-0">
          Thư viện Media (Supabase Storage)
        </h1>
      </div>
      <MediaManagerClient initialMedia={media} />
    </AdminShell>
  );
}
