import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { canManageMcp, getAdminSession } from "@/lib/auth";
import {
  listMcpCallLogs,
  listMcpTools,
  triggerManualMcpImport,
  updateMcpToolConfig,
} from "@/lib/repository";
import type { McpToolUsage } from "@/lib/types";

export async function GET() {
  const session = await getAdminSession();
  if (!session || !canManageMcp(session.role)) {
    return NextResponse.json({ error: "Chỉ quản trị viên mới có quyền xem cấu hình MCP." }, { status: 403 });
  }
  const [tools, logs] = await Promise.all([listMcpTools(), listMcpCallLogs(50)]);
  return NextResponse.json({ tools, logs });
}

export async function PATCH(request: Request) {
  const session = await getAdminSession();
  if (!session || !canManageMcp(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as {
    name?: string;
    enabled?: boolean;
    usage?: McpToolUsage;
    schedule_minutes?: number;
    params?: Record<string, unknown>;
    resetCircuit?: boolean;
  } | null;

  if (!body?.name) {
    return NextResponse.json({ error: "Thiếu tên tool" }, { status: 400 });
  }

  try {
    const updated = await updateMcpToolConfig({
      name: body.name,
      enabled: Boolean(body.enabled),
      usage: body.usage ?? "widget",
      schedule_minutes: Number(body.schedule_minutes) || 5,
      params: body.params ?? {},
      resetCircuit: Boolean(body.resetCircuit),
    });
    return NextResponse.json({ ok: true, tool: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Không cập nhật được tool" },
      { status: 500 }
    );
  }
}

/** POST: Kích hoạt nhập bài thủ công từ tool importer -> tạo bài nháp trạng thái `review` */
export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session || !canManageMcp(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { toolName?: string };
  const toolName = body.toolName || "get_daily_market_brief";
  const article = await triggerManualMcpImport(toolName);
  revalidatePath("/admin/bai-viet");
  return NextResponse.json({ ok: true, article });
}
