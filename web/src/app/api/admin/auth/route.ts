import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  DEMO_SESSION_COOKIE,
  makeDemoCookieValue,
  verifyDemoPassword,
} from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase";
import type { AuthorRole } from "@/lib/types";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    action?: "login" | "logout";
    email?: string;
    password?: string;
    role?: AuthorRole;
  };

  const cookieStore = await cookies();

  if (body.action === "logout") {
    if (isSupabaseConfigured()) {
      const sb = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            getAll: () => cookieStore.getAll(),
            setAll: (list: Array<{ name: string; value: string; options?: Record<string, unknown> }>) => {
              list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
            },
          },
        }
      );
      await sb.auth.signOut();
    }
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(DEMO_SESSION_COOKIE);
    return res;
  }

  // Đăng nhập bằng Supabase Auth khi đã cấu hình env
  if (isSupabaseConfigured()) {
    if (!body.email || !body.password) {
      return NextResponse.json({ error: "Vui lòng nhập email và mật khẩu." }, { status: 400 });
    }
    const sb = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => cookieStore.getAll(),
          setAll: (list: Array<{ name: string; value: string; options?: Record<string, unknown> }>) => {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          },
        },
      }
    );
    const { error } = await sb.auth.signInWithPassword({
      email: body.email,
      password: body.password,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return NextResponse.json({ ok: true, mode: "supabase" });
  }

  // Chế độ Demo khi chưa cấu hình Supabase
  const password = body.password ?? "";
  if (!verifyDemoPassword(password)) {
    return NextResponse.json(
      { error: "Mật khẩu chế độ Demo không đúng (mặc định: hoiquan2026)." },
      { status: 401 }
    );
  }
  const role: AuthorRole =
    body.role === "author" || body.role === "editor" || body.role === "admin"
      ? body.role
      : "admin";

  const res = NextResponse.json({ ok: true, mode: "demo", role });
  res.cookies.set(DEMO_SESSION_COOKIE, makeDemoCookieValue(role), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return res;
}
