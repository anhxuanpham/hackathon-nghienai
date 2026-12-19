"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthorRole } from "@/lib/types";

interface LoginFormProps {
  supabaseMode: boolean;
}

export function LoginForm({ supabaseMode }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState(supabaseMode ? "" : "hoiquan2026");
  const [role, setRole] = useState<AuthorRole>("admin");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login",
          email,
          password,
          role,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Đăng nhập không thành công.");
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Không thể kết nối máy chủ đăng nhập.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {supabaseMode ? (
        <div>
          <label htmlFor="email" className="block text-[13px] font-medium text-ink mb-1">
            Email tài khoản Supabase Auth
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="bien-tap@hoiquantrading.com"
            className="w-full border border-ink bg-paper px-3 py-2 text-[15px] rounded-[2px]"
          />
        </div>
      ) : (
        <div className="border border-rule bg-paper-alt/60 p-3 text-[13px] text-ink-2">
          <strong className="text-ink">Chế độ Demo cục bộ:</strong> Chưa phát hiện biến môi trường
          Supabase. Chọn vai trò biên tập để trải nghiệm phân quyền CMS & quản trị MCP (mật khẩu mặc
          định: <code>hoiquan2026</code>).
          <div className="mt-3">
            <label htmlFor="role" className="block text-[12px] uppercase tracking-[0.05em] mb-1">
              Vai trò đăng nhập thử
            </label>
            <select
              id="role"
              value={role}
              onChange={(e) => setRole(e.target.value as AuthorRole)}
              className="w-full border border-ink bg-paper px-2.5 py-1.5 text-[14px] text-ink rounded-[2px]"
            >
              <option value="admin">Quản trị viên (Admin — toàn quyền CMS + MCP + API Key)</option>
              <option value="editor">Biên tập viên (Editor — duyệt, hẹn giờ và xuất bản bài)</option>
              <option value="author">Tác giả (Author — chỉ lưu nháp và gửi duyệt)</option>
            </select>
          </div>
        </div>
      )}

      <div>
        <label htmlFor="password" className="block text-[13px] font-medium text-ink mb-1">
          Mật khẩu
        </label>
        <input
          id="password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full border border-ink bg-paper px-3 py-2 text-[15px] rounded-[2px]"
        />
      </div>

      {error && (
        <p className="text-[14px] text-down border-l-2 border-down pl-3 m-0">{error}</p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full border border-ink bg-ink text-paper py-2.5 text-[15px] font-medium rounded-[2px] cursor-pointer hover:bg-accent hover:border-accent disabled:opacity-50"
      >
        {loading ? "Đang xác thực..." : "Đăng nhập tòa soạn"}
      </button>
    </form>
  );
}
