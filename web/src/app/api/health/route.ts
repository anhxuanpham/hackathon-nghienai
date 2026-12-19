import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "hqt-news-web",
    storage: isSupabaseConfigured() ? "supabase" : "demo",
    timestamp: new Date().toISOString(),
  });
}
