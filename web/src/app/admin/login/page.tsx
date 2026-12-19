import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/LoginForm";
import { getAdminSession } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const session = await getAdminSession();
  if (session) redirect("/admin");

  return (
    <div className="min-h-screen bg-paper text-ink flex items-center justify-center px-4">
      <div className="w-full max-w-[440px] border-t-2 border-ink border-b border-rule py-7">
        <div className="kicker mb-1">Hệ thống quản trị tòa soạn</div>
        <h1 className="font-serif text-[30px] font-bold text-ink mt-0 mb-2">
          Hội Quán Trading
        </h1>
        <p className="text-[14px] text-ink-2 mt-0 mb-6">
          Đăng nhập để soạn thảo, duyệt bài, cấu hình đồng bộ MCP và quản lý khóa API.
        </p>

        <LoginForm supabaseMode={isSupabaseConfigured()} />

        <div className="mt-6 pt-4 border-t border-rule text-[13px] text-ink-2 flex justify-between">
          <Link href="/" className="text-ink hover:underline underline-offset-4">
            ← Quay lại trang tin
          </Link>
          <span>Khuyến nghị bật MFA trên Supabase</span>
        </div>
      </div>
    </div>
  );
}
