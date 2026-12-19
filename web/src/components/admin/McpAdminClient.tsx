"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatExactDateTime } from "@/lib/format";
import type { McpCallLog, McpTool, McpToolUsage } from "@/lib/types";

interface McpAdminClientProps {
  initialTools: McpTool[];
  initialLogs: McpCallLog[];
}

export function McpAdminClient({ initialTools, initialLogs }: McpAdminClientProps) {
  const router = useRouter();
  const [tools, setTools] = useState(initialTools);
  const [paramDrafts, setParamDrafts] = useState<Record<string, string>>(
    Object.fromEntries(initialTools.map((t) => [t.name, JSON.stringify(t.params ?? {})]))
  );
  const [busyTool, setBusyTool] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function saveTool(tool: McpTool, overrides?: Partial<McpTool> & { resetCircuit?: boolean }) {
    setBusyTool(tool.name);
    setMessage(null);
    let parsedParams = tool.params;
    try {
      parsedParams = JSON.parse(paramDrafts[tool.name] || "{}") as Record<string, unknown>;
    } catch {
      setMessage(`Lỗi JSON ở tham số của tool ${tool.name}.`);
      setBusyTool(null);
      return;
    }

    try {
      const res = await fetch("/api/admin/mcp", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: tool.name,
          enabled: overrides?.enabled ?? tool.enabled,
          usage: overrides?.usage ?? tool.usage,
          schedule_minutes: overrides?.schedule_minutes ?? tool.schedule_minutes,
          params: parsedParams,
          resetCircuit: overrides?.resetCircuit ?? false,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; tool?: McpTool; error?: string };
      if (!res.ok || !data.tool) {
        setMessage(`Lỗi: ${data.error ?? "Không cập nhật được tool."}`);
        return;
      }
      setTools((prev) => prev.map((t) => (t.name === tool.name ? data.tool! : t)));
      setMessage(`Đã lưu cấu hình tool ${tool.name}.`);
      router.refresh();
    } finally {
      setBusyTool(null);
    }
  }

  async function runManualImport(toolName: string) {
    setBusyTool(toolName);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolName }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        article?: { id: string; title: string };
        error?: string;
      };
      if (!res.ok || !data.article) {
        setMessage(`Lỗi nhập bài: ${data.error ?? "Không rõ nguyên nhân"}`);
        return;
      }
      setMessage(
        `Đã tạo bài nháp trạng thái review: “${data.article.title}”. Vào mục Bài viết → Chờ duyệt để rà soát trước khi đăng.`
      );
      router.refresh();
    } finally {
      setBusyTool(null);
    }
  }

  return (
    <div className="space-y-8">
      {message && (
        <div className="border-l-2 border-accent bg-paper-alt/60 px-4 py-2.5 text-[14px] text-ink">
          {message}
        </div>
      )}

      {/* Bảng Tool Registry */}
      <section>
        <div className="pb-2 border-b-2 border-ink mb-4">
          <h2 className="font-serif text-[22px] font-bold m-0">
            Danh sách MCP Tools đã phát hiện ({tools.length})
          </h2>
          <p className="text-[13px] text-ink-2 mt-1 mb-0">
            Cloudflare Worker tự đồng bộ <code>tools/list</code> mỗi 6 giờ. Nếu{" "}
            <code>schema_hash</code> đổi, hệ thống tự tắt tool đó và cảnh báo quản trị viên. Chỉ
            tham số cố định lưu ở đây mới được Worker gửi lên MCP Hội Quán.
          </p>
        </div>

        <div className="divide-y divide-rule border-b border-rule">
          {tools.map((tool) => {
            const circuitOpen =
              tool.circuit_open_until && Date.parse(tool.circuit_open_until) > Date.now();
            return (
              <div key={tool.name} className="py-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <code className="text-[16px] font-bold text-ink">{tool.name}</code>
                      <span
                        className={`text-[12px] uppercase font-semibold ${
                          tool.enabled ? "text-up" : "text-ink-2"
                        }`}
                      >
                        {tool.enabled ? "Đang bật" : "Đang tắt"}
                      </span>
                      {circuitOpen && (
                        <span className="text-[12px] font-semibold text-down">
                          · Circuit breaker mở đến {formatExactDateTime(tool.circuit_open_until)}
                        </span>
                      )}
                    </div>
                    <p className="text-[14px] text-ink-2 mt-1 mb-1 max-w-[75ch]">
                      {tool.description}
                    </p>
                    <div className="text-[12px] text-ink-2 tabular">
                      Schema hash: <code>{tool.schema_hash.slice(0, 16)}…</code> · Đồng bộ gần nhất:{" "}
                      {formatExactDateTime(tool.last_synced_at)}
                    </div>
                    {tool.last_error && (
                      <div className="text-[12px] text-down mt-1">
                        Lỗi gần nhất: {tool.last_error}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyTool === tool.name}
                      onClick={() => saveTool(tool, { enabled: !tool.enabled })}
                      className={`border px-3 py-1.5 text-[13px] font-medium cursor-pointer ${
                        tool.enabled
                          ? "border-rule bg-paper text-ink hover:border-ink"
                          : "border-ink bg-ink text-paper hover:bg-accent hover:border-accent"
                      }`}
                    >
                      {tool.enabled ? "Tắt tool" : "Bật tool"}
                    </button>
                    {tool.usage === "importer" && (
                      <button
                        type="button"
                        disabled={busyTool === tool.name}
                        onClick={() => runManualImport(tool.name)}
                        className="border border-accent text-accent px-3 py-1.5 text-[13px] font-medium bg-paper cursor-pointer hover:bg-accent hover:text-paper"
                      >
                        Nhập bài chờ duyệt ngay
                      </button>
                    )}
                    {circuitOpen && (
                      <button
                        type="button"
                        disabled={busyTool === tool.name}
                        onClick={() => saveTool(tool, { resetCircuit: true })}
                        className="border border-down text-down px-3 py-1.5 text-[13px] bg-paper cursor-pointer"
                      >
                        Đóng circuit breaker
                      </button>
                    )}
                  </div>
                </div>

                {/* Cấu hình chi tiết */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 text-[13px]">
                  <div className="md:col-span-3">
                    <label className="block text-[11px] uppercase text-ink-2 mb-1">Cách dùng</label>
                    <select
                      value={tool.usage}
                      onChange={(e) =>
                        setTools((prev) =>
                          prev.map((t) =>
                            t.name === tool.name
                              ? { ...t, usage: e.target.value as McpToolUsage }
                              : t
                          )
                        )
                      }
                      className="w-full border border-rule bg-paper px-2.5 py-1.5"
                    >
                      <option value="widget">Khối dữ liệu (widget)</option>
                      <option value="importer">Nhập bài nháp (importer)</option>
                      <option value="embed">Chèn trong bài (embed)</option>
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[11px] uppercase text-ink-2 mb-1">
                      Chu kỳ (phút)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={tool.schedule_minutes}
                      onChange={(e) =>
                        setTools((prev) =>
                          prev.map((t) =>
                            t.name === tool.name
                              ? { ...t, schedule_minutes: Number(e.target.value) || 5 }
                              : t
                          )
                        )
                      }
                      className="w-full border border-rule bg-paper px-2.5 py-1.5 tabular"
                    />
                  </div>

                  <div className="md:col-span-5">
                    <label className="block text-[11px] uppercase text-ink-2 mb-1">
                      Tham số cố định (JSON)
                    </label>
                    <input
                      type="text"
                      value={paramDrafts[tool.name] ?? "{}"}
                      onChange={(e) =>
                        setParamDrafts((prev) => ({ ...prev, [tool.name]: e.target.value }))
                      }
                      className="w-full border border-rule bg-paper px-2.5 py-1.5 font-mono text-[12px]"
                    />
                  </div>

                  <div className="md:col-span-2 flex items-end">
                    <button
                      type="button"
                      disabled={busyTool === tool.name}
                      onClick={() => saveTool(tool)}
                      className="w-full border border-ink bg-paper text-ink py-1.5 font-medium cursor-pointer hover:bg-ink hover:text-paper"
                    >
                      Lưu tham số
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Nhật ký gọi MCP (7 ngày) */}
      <section>
        <div className="pb-2 border-b-2 border-ink mb-3">
          <h2 className="font-serif text-[22px] font-bold m-0">
            Nhật ký gọi MCP (lưu tối đa 7 ngày)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px] tabular">
            <thead>
              <tr className="border-b border-ink text-left text-[11px] uppercase text-ink-2">
                <th className="py-2 pr-3">Thời điểm</th>
                <th className="py-2 px-3">Tool</th>
                <th className="py-2 px-3">Hash tham số</th>
                <th className="py-2 px-3">Trạng thái</th>
                <th className="py-2 px-3 text-right">Độ trễ</th>
                <th className="py-2 pl-3">Chi tiết lỗi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {initialLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-3 whitespace-nowrap text-ink-2">
                    {formatExactDateTime(log.created_at)}
                  </td>
                  <td className="py-2 px-3 font-mono text-[12px]">{log.tool_name}</td>
                  <td className="py-2 px-3 font-mono text-[12px] text-ink-2">{log.params_hash}</td>
                  <td
                    className={`py-2 px-3 font-semibold ${
                      log.status === "ok" ? "text-up" : "text-down"
                    }`}
                  >
                    {log.status}
                  </td>
                  <td className="py-2 px-3 text-right">{log.latency_ms} ms</td>
                  <td className="py-2 pl-3 text-ink-2">{log.error ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
