import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { isSupabaseConfigured, getSupabaseServiceClient } from "./supabase";
import type { AuthorRole } from "./types";

export const DEMO_SESSION_COOKIE = "hqt_demo_session";

export interface AdminSession {
  mode: "supabase" | "demo";
  userId: string;
  email: string;
  authorId: string;
  authorName: string;
  role: AuthorRole;
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function verifyDemoPassword(input: string): boolean {
  const expected = process.env.DEMO_ADMIN_PASSWORD || "hoiquan2026";
  const a = Buffer.from(sha256Hex(input));
  const b = Buffer.from(sha256Hex(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function makeDemoCookieValue(role: AuthorRole = "admin"): string {
  const secret = process.env.DEMO_ADMIN_PASSWORD || "hoiquan2026";
  const sig = sha256Hex(`hqt-demo:${role}:${secret}`).slice(0, 24);
  return `${role}.${sig}`;
}

export function parseDemoCookie(raw: string | undefined): AuthorRole | null {
  if (!raw) return null;
  const [role, sig] = raw.split(".");
  if (role !== "admin" && role !== "editor" && role !== "author") return null;
  const expected = makeDemoCookieValue(role).split(".")[1];
  if (!sig || sig !== expected) return null;
  return role;
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();

  if (!isSupabaseConfigured()) {
    const raw = cookieStore.get(DEMO_SESSION_COOKIE)?.value;
    const role = parseDemoCookie(raw);
    if (!role) return null;

    const map: Record<AuthorRole, { authorId: string; authorName: string; email: string }> = {
      admin: {
        authorId: "author-1",
        authorName: "Nguyễn Minh Khôi",
        email: "khoi.nguyen@hoiquantrading.com",
      },
      editor: {
        authorId: "author-2",
        authorName: "Trần Thu Hà",
        email: "ha.tran@hoiquantrading.com",
      },
      author: {
        authorId: "author-3",
        authorName: "Lê Quốc Bảo",
        email: "bao.le@hoiquantrading.com",
      },
    };

    return {
      mode: "demo",
      userId: `demo-${role}`,
      role,
      ...map[role],
    };
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll() {
          // Server component read-only cookie access
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const service = getSupabaseServiceClient() ?? supabase;
  const { data: author } = await service
    .from("authors")
    .select("id, name, role")
    .eq("user_id", user.id)
    .single();

  if (!author) return null;

  return {
    mode: "supabase",
    userId: user.id,
    email: user.email ?? "",
    authorId: author.id,
    authorName: author.name,
    role: author.role as AuthorRole,
  };
}

export function canPublish(role: AuthorRole): boolean {
  return role === "editor" || role === "admin";
}

export function canManageMcp(role: AuthorRole): boolean {
  return role === "admin";
}
