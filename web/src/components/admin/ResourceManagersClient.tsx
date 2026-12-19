"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Category, Media } from "@/lib/types";

export function CategoryManagerClient({
  initialCategories,
  canEdit,
}: {
  initialCategories: Category[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [categories, setCategories] = useState(initialCategories);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/admin/resources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resource: "categories", name, description }),
    });
    const data = (await res.json()) as { ok?: boolean; category?: Category; error?: string };
    if (!res.ok || !data.category) {
      setMsg(data.error ?? "Không tạo được chuyên mục.");
      return;
    }
    setCategories((prev) => [...prev, data.category!]);
    setName("");
    setDescription("");
    setMsg("Đã thêm chuyên mục.");
    router.refresh();
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div className="lg:col-span-7">
        <table className="w-full border-collapse text-[14px]">
          <thead>
            <tr className="border-b border-ink text-left text-[12px] uppercase text-ink-2">
              <th className="py-2 pr-3">Thứ tự</th>
              <th className="py-2 px-3">Chuyên mục</th>
              <th className="py-2 px-3">Slug</th>
              <th className="py-2 pl-3">Mô tả</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {categories.map((c) => (
              <tr key={c.id}>
                <td className="py-2.5 pr-3 tabular text-ink-2">{c.sort_order}</td>
                <td className="py-2.5 px-3 font-semibold">{c.name}</td>
                <td className="py-2.5 px-3 font-mono text-[12px] text-ink-2">/{c.slug}</td>
                <td className="py-2.5 pl-3 text-ink-2">{c.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {canEdit && (
        <form onSubmit={handleAdd} className="lg:col-span-5 border-t-2 border-ink pt-3 space-y-3">
          <h2 className="font-serif text-[20px] font-bold m-0">Thêm chuyên mục mới</h2>
          <div>
            <label className="block text-[12px] uppercase text-ink-2 mb-1">Tên chuyên mục</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Nguyên liệu công nghiệp"
              className="w-full border border-ink bg-paper px-3 py-2 text-[14px]"
            />
          </div>
          <div>
            <label className="block text-[12px] uppercase text-ink-2 mb-1">Mô tả ngắn</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full border border-rule bg-paper px-3 py-2 text-[14px]"
            />
          </div>
          {msg && <p className="text-[13px] text-ink m-0">{msg}</p>}
          <button
            type="submit"
            className="border border-ink bg-ink text-paper px-4 py-2 text-[14px] cursor-pointer hover:bg-accent hover:border-accent"
          >
            Thêm chuyên mục
          </button>
        </form>
      )}
    </div>
  );
}

export function MediaManagerClient({ initialMedia }: { initialMedia: Media[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initialMedia);
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [credit, setCredit] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/admin/resources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resource: "media", url, alt, caption, credit }),
    });
    const data = (await res.json()) as { ok?: boolean; media?: Media; error?: string };
    if (!res.ok || !data.media) {
      setMsg(data.error ?? "Không thêm được ảnh.");
      return;
    }
    setItems((prev) => [data.media!, ...prev]);
    setUrl("");
    setAlt("");
    setCaption("");
    setCredit("");
    setMsg("Đã lưu tài nguyên ảnh.");
    router.refresh();
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div className="lg:col-span-7 divide-y divide-rule border-y border-rule">
        {items.map((m) => (
          <div key={m.id} className="py-4 flex flex-col sm:flex-row gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={m.url}
              alt={m.alt}
              className="w-full sm:w-[200px] h-auto border border-rule object-cover"
            />
            <div className="text-[14px] space-y-1">
              <div className="font-semibold text-ink">{m.alt}</div>
              {m.caption && <div className="text-ink-2">{m.caption}</div>}
              <div className="text-[12px] text-ink-2">
                Nguồn (credit): <strong className="text-ink">{m.credit}</strong>
              </div>
              <div className="text-[12px] font-mono text-ink-2 break-all">{m.url}</div>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={handleAdd} className="lg:col-span-5 border-t-2 border-ink pt-3 space-y-3">
        <h2 className="font-serif text-[20px] font-bold m-0">Thêm ảnh / biểu đồ vào thư viện</h2>
        <p className="text-[13px] text-ink-2 m-0">
          Quy định tòa soạn: bắt buộc điền mô tả ảnh (<code>alt</code>) và nguồn (<code>credit</code>
          ). Không dùng ảnh minh họa AI hoặc ảnh stock chung chung.
        </p>
        <div>
          <label className="block text-[12px] uppercase text-ink-2 mb-1">
            URL ảnh (Supabase Storage hoặc /charts/...)
          </label>
          <input
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="/charts/mxv-index-q4.svg"
            className="w-full border border-ink bg-paper px-3 py-2 text-[14px]"
          />
        </div>
        <div>
          <label className="block text-[12px] uppercase text-ink-2 mb-1">
            Mô tả thay thế — alt (bắt buộc)
          </label>
          <input
            required
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            className="w-full border border-ink bg-paper px-3 py-2 text-[14px]"
          />
        </div>
        <div>
          <label className="block text-[12px] uppercase text-ink-2 mb-1">Chú thích hiển thị</label>
          <input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            className="w-full border border-rule bg-paper px-3 py-2 text-[14px]"
          />
        </div>
        <div>
          <label className="block text-[12px] uppercase text-ink-2 mb-1">
            Nguồn ảnh — credit (bắt buộc)
          </label>
          <input
            required
            value={credit}
            onChange={(e) => setCredit(e.target.value)}
            placeholder="MXV / Reuters / Đồ họa Hội Quán Trading"
            className="w-full border border-ink bg-paper px-3 py-2 text-[14px]"
          />
        </div>
        {msg && <p className="text-[13px] text-ink m-0">{msg}</p>}
        <button
          type="submit"
          className="border border-ink bg-ink text-paper px-4 py-2 text-[14px] cursor-pointer hover:bg-accent hover:border-accent"
        >
          Lưu vào thư viện
        </button>
      </form>
    </div>
  );
}
