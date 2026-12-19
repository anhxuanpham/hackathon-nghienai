"use client";

import { useState } from "react";
import { formatExactDateTime } from "@/lib/format";
import type { ApiKeyRecord } from "@/lib/types";

interface ApiKeysClientProps {
  initialKeys: ApiKeyRecord[];
}

export function ApiKeysClient({ initialKeys }: ApiKeysClientProps) {
  const [keys, setKeys] = useState(initialKeys);
  const [name, setName] = useState("");
  const [rateLimit, setRateLimit] = useState(60);
  const [createdPlainKey, setCreatedPlainKey] = useState<string | null>(null);
  const [testApiKey, setTestApiKey] = useState("hqt_demo_key_2026");
  const [testAction, setTestAction] = useState<
    "tools/list" | "list_latest" | "search_articles" | "get_article" | "list_categories" | "resource"
  >("tools/list");
  const [testParam, setTestParam] = useState("dau wti");
  const [testOutput, setTestOutput] = useState<string>("");
  const [testing, setTesting] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreatedPlainKey(null);
    const res = await fetch("/api/admin/resources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resource: "api-keys", name, rate_limit: rateLimit }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      record?: ApiKeyRecord;
      plainKey?: string;
    };
    if (res.ok && data.record && data.plainKey) {
      setKeys((prev) => [data.record!, ...prev]);
      setCreatedPlainKey(data.plainKey);
      setTestApiKey(data.plainKey);
      setName("");
    }
  }

  async function handleRevoke(id: string) {
    const res = await fetch(`/api/admin/resources?resource=api-keys&id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setKeys((prev) =>
        prev.map((k) => (k.id === id ? { ...k, revoked_at: new Date().toISOString() } : k))
      );
    }
  }

  async function runMcpTest() {
    setTesting(true);
    setTestOutput("");

    let payload: Record<string, unknown>;
    if (testAction === "tools/list") {
      payload = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };
    } else if (testAction === "list_categories") {
      payload = {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "list_categories", arguments: {} },
      };
    } else if (testAction === "list_latest") {
      payload = {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "list_latest", arguments: { limit: 5 } },
      };
    } else if (testAction === "search_articles") {
      payload = {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "search_articles", arguments: { query: testParam || "dau wti", limit: 5 } },
      };
    } else if (testAction === "get_article") {
      payload = {
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: {
          name: "get_article",
          arguments: {
            slug: testParam || "mxv-index-vuot-2260-diem-nho-luc-keo-dau-wti-va-robusta",
          },
        },
      };
    } else {
      payload = {
        jsonrpc: "2.0",
        id: 6,
        method: "resources/read",
        params: {
          uri: `article://${testParam || "mxv-index-vuot-2260-diem-nho-luc-keo-dau-wti-va-robusta"}`,
        },
      };
    }

    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          Authorization: `Bearer ${testApiKey}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      setTestOutput(`HTTP ${res.status}\n${JSON.stringify(json, null, 2)}`);
    } catch (err) {
      setTestOutput(String(err));
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Danh sách API Key */}
        <section className="lg:col-span-7">
          <h2 className="font-serif text-[22px] font-bold pb-2 border-b-2 border-ink mt-0 mb-3">
            Danh sách khóa API (lưu dạng SHA-256 hash)
          </h2>
          <table className="w-full border-collapse text-[13px] tabular">
            <thead>
              <tr className="border-b border-ink text-left text-[11px] uppercase text-ink-2">
                <th className="py-2 pr-2">Tên khóa</th>
                <th className="py-2 px-2">Tiền tố</th>
                <th className="py-2 px-2">Giới hạn</th>
                <th className="py-2 px-2">Trạng thái</th>
                <th className="py-2 pl-2 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {keys.map((k) => (
                <tr key={k.id}>
                  <td className="py-2.5 pr-2 font-medium">
                    <div>{k.name}</div>
                    <div className="text-[11px] text-ink-2">
                      Dùng gần nhất: {formatExactDateTime(k.last_used_at)}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 font-mono text-[12px]">{k.key_prefix}…</td>
                  <td className="py-2.5 px-2">{k.rate_limit}/phút</td>
                  <td className="py-2.5 px-2">
                    {k.revoked_at ? (
                      <span className="text-down font-semibold">Đã thu hồi</span>
                    ) : (
                      <span className="text-up font-semibold">Hoạt động</span>
                    )}
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    {!k.revoked_at && (
                      <button
                        type="button"
                        onClick={() => handleRevoke(k.id)}
                        className="text-down bg-transparent border-0 cursor-pointer hover:underline"
                      >
                        Thu hồi
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Tạo API Key mới */}
        <form onSubmit={handleCreate} className="lg:col-span-5 border-t-2 border-ink pt-3 space-y-3">
          <h2 className="font-serif text-[20px] font-bold m-0">Cấp API key mới cho `/api/mcp`</h2>
          <div>
            <label className="block text-[12px] uppercase text-ink-2 mb-1">Tên ứng dụng / Agent</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Claude Desktop — Phòng Phân tích"
              className="w-full border border-ink bg-paper px-3 py-2 text-[14px]"
            />
          </div>
          <div>
            <label className="block text-[12px] uppercase text-ink-2 mb-1">
              Giới hạn (request / phút)
            </label>
            <input
              type="number"
              min={1}
              max={600}
              value={rateLimit}
              onChange={(e) => setRateLimit(Number(e.target.value) || 60)}
              className="w-full border border-rule bg-paper px-3 py-2 text-[14px] tabular"
            />
          </div>
          <button
            type="submit"
            className="border border-ink bg-ink text-paper px-4 py-2 text-[14px] cursor-pointer hover:bg-accent hover:border-accent"
          >
            Tạo khóa mới
          </button>

          {createdPlainKey && (
            <div className="border border-accent bg-paper-alt p-3 text-[13px]">
              <div className="font-semibold text-ink mb-1">
                Sao chép ngay (khóa chỉ hiển thị một lần duy nhất):
              </div>
              <code className="block break-all text-[12px] bg-paper p-2 border border-rule">
                {createdPlainKey}
              </code>
            </div>
          )}
        </form>
      </div>

      {/* Công cụ kiểm thử trực tiếp MCP Server /api/mcp */}
      <section className="border-t-2 border-ink pt-5">
        <div className="kicker">Kiểm thử trực tiếp P4</div>
        <h2 className="font-serif text-[22px] font-bold mt-1 mb-3">
          Gọi thử MCP Server chỉ đọc (POST /api/mcp)
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-[14px] mb-4">
          <div className="md:col-span-4">
            <label className="block text-[11px] uppercase text-ink-2 mb-1">
              Bearer API Key (Demo: hqt_demo_key_2026)
            </label>
            <input
              value={testApiKey}
              onChange={(e) => setTestApiKey(e.target.value)}
              className="w-full border border-ink bg-paper px-3 py-2 font-mono text-[13px]"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] uppercase text-ink-2 mb-1">Thao tác MCP</label>
            <select
              value={testAction}
              onChange={(e) => setTestAction(e.target.value as typeof testAction)}
              className="w-full border border-rule bg-paper px-3 py-2"
            >
              <option value="tools/list">tools/list</option>
              <option value="list_latest">tools/call → list_latest</option>
              <option value="search_articles">tools/call → search_articles</option>
              <option value="get_article">tools/call → get_article (Markdown)</option>
              <option value="list_categories">tools/call → list_categories</option>
              <option value="resource">resources/read → article://slug</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] uppercase text-ink-2 mb-1">
              Query / Slug (tùy thao tác)
            </label>
            <input
              value={testParam}
              onChange={(e) => setTestParam(e.target.value)}
              placeholder="dau wti hoặc slug bài"
              className="w-full border border-rule bg-paper px-3 py-2"
            />
          </div>
          <div className="md:col-span-2 flex items-end">
            <button
              type="button"
              disabled={testing}
              onClick={runMcpTest}
              className="w-full border border-ink bg-ink text-paper py-2 font-medium cursor-pointer hover:bg-accent hover:border-accent"
            >
              {testing ? "Đang gọi..." : "Gửi JSON-RPC"}
            </button>
          </div>
        </div>

        {testOutput && (
          <pre className="border border-rule bg-paper-alt/60 p-4 text-[12px] overflow-x-auto max-h-[420px] m-0">
            {testOutput}
          </pre>
        )}
      </section>
    </div>
  );
}
