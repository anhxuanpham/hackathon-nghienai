"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { AdminSession } from "@/lib/auth";

interface AdminShellProps {
  session: AdminSession;
  children: React.ReactNode;
}

const ROLE_LABEL: Record<AdminSession["role"], string> = {
  admin: "Quản trị viên",
  editor: "Biên tập viên",
  author: "Tác giả",
};

export function AdminShell({ session, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const navItems = [
    { href: "/admin", label: "Tổng quan" },
    { href: "/admin/bai-viet", label: "Bài viết" },
    { href: "/admin/chuyen-muc", label: "Chuyên mục" },
    { href: "/admin/media", label: "Thư viện ảnh" },
    { href: "/admin/tac-gia", label: "Tác giả" },
    ...(session.role === "admin"
      ? [
          { href: "/admin/mcp", label: "Quản trị MCP" },
          { href: "/admin/api-keys", label: "MCP Server & API Key" },
        ]
      : []),
  ];

  async function handleLogout() {
    await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      <header className="border-b-2 border-ink bg-paper">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-rule text-[13px]">
            <div className="flex items-center gap-3">
              <Link href="/admin" className="font-serif text-[20px] font-bold text-ink no-underline">
                Tòa soạn Hội Quán Trading
              </Link>
              <span className="border border-rule px-2 py-0.5 text-[11px] uppercase tracking-[0.06em] text-ink-2">
                {session.mode === "supabase" ? "Supabase Live" : "Chế độ Demo"}
              </span>
            </div>

            <div className="flex items-center gap-4 text-ink-2">
              <span>
                <strong className="text-ink">{session.authorName}</strong> ({ROLE_LABEL[session.role]})
              </span>
              <Link href="/" className="text-ink hover:underline underline-offset-4">
                Xem trang tin →
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="border border-rule px-2.5 py-1 text-ink bg-transparent cursor-pointer hover:border-ink"
              >
                Đăng xuất
              </button>
            </div>
          </div>

          <nav aria-label="Điều hướng quản trị" className="overflow-x-auto">
            <ul className="flex items-center gap-6 py-2.5 text-[14px] font-medium whitespace-nowrap list-none m-0 p-0">
              {navItems.map((item) => {
                const active =
                  item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`no-underline hover:underline underline-offset-4 decoration-accent ${
                        active ? "text-accent font-semibold underline" : "text-ink"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 py-7 flex-1">{children}</main>
    </div>
  );
}
