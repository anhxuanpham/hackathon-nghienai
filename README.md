# Hội Quán Trading — Trang tin tức Hàng hóa Phái sinh tích hợp MCP 2 chiều

Trang tin tức chuyên sâu về thị trường hàng hóa phái sinh liên thông Sở Giao dịch Hàng hóa Việt Nam (MXV), triển khai trọn vẹn theo đặc tả trong [Plan & spec — Trang tin tức tích hợp MCP Hội Quán Trading.md](./Plan%20%26%20spec%20%E2%80%94%20Trang%20tin%20t%E1%BB%A9c%20t%C3%ADch%20h%E1%BB%A3p%20MCP%20H%E1%BB%99i%20Qu%C3%A1n%20Trading.md).

## Kiến trúc tổng thể (0 đồng/tháng trên 5 công nghệ bắt buộc)

- **Next.js (App Router) trên Bun trong Docker** (`web/`): Render ISR/SSR toàn bộ trang công khai, CMS quản trị `/admin` và MCP Server chỉ đọc `/api/mcp`.
- **Cloudflare Workers + Cron Triggers** (`worker/`): Lớp **MCP Client** chạy tách biệt hoàn toàn khỏi web — gọi MCP Hội Quán theo lịch, lưu snapshot & log vào Supabase bằng batch request (tối ưu dưới hạn mức 10 ms CPU, 50 subrequest và 3 MB của gói Free).
- **Supabase (Postgres + Auth + Storage)** (`supabase/migrations/`): 10 bảng (9 MVP + `api_keys` P4), bật Row Level Security toàn bộ, hỗ trợ tìm kiếm tiếng Việt không dấu (`unaccent` + `pg_trgm`).
- **Cloudflare Tunnel** (`docker-compose.yml`): Đưa container Next.js ra internet không cần mở port, không lộ IP gốc.
- **GitHub Actions** (`.github/workflows/`): CI build/typecheck, deploy Worker tự động và backup Postgres hằng ngày (lưu 14 bản).

```
Độc giả / AI Agent
        │
        ▼
  Cloudflare Edge (SSL, CDN cache 60s, WAF)
        │  Cloudflare Tunnel (cloudflared)
        ▼
  Next.js App Router (Bun / Docker)
   ├── Trang công khai (/, /thi-truong, /[chuyen-muc]/[slug], /tim-kiem, /rss.xml, /sitemap.xml)
   ├── CMS & Quản trị MCP (/admin — Supabase Auth + phân quyền author/editor/admin)
   └── MCP Server chỉ đọc (POST /api/mcp — Bearer API key, 60 req/phút)
        │  (Anon key + RLS; chỉ đọc mcp_snapshots)
        ▼
  Supabase Postgres + Auth + Storage
        ▲  (Service role key; batch upsert)
  Cloudflare Worker Cron (*/5 * * * *, 0 */6 * * *, 0 2 * * *)
        │  Streamable HTTP (Mcp-Session-Id, retry 1s/4s/16s, circuit breaker)
        ▼
  MCP Server Hội Quán Trading (secret HQT_MCP_URL)
```

## Chạy nhanh cục bộ (Demo mode chạy ngay không cần `.env`)

Khi chưa cấu hình `NEXT_PUBLIC_SUPABASE_URL`, ứng dụng tự động bật chế độ Demo với dữ liệu hàng hóa MXV thực tế (12 hợp đồng WTI, Brent, Khí tự nhiên, Robusta, Arabica, Đậu tương, Ngô, Lúa mì, Bạc, Đồng, Bạch kim; 9 bài viết mẫu; snapshot MCP & API key demo).

```bash
cd web
npm install    # hoặc: bun install
npm run dev    # hoặc: bun --bun run dev
```

Mở trình duyệt tại `http://localhost:3000`:
- Trang nhất: `http://localhost:3000/`
- Bảng giá thị trường MCP: `http://localhost:3000/thi-truong`
- Tìm kiếm không dấu: `http://localhost:3000/tim-kiem?q=dau+wti`
- Quản trị Tòa soạn & MCP: `http://localhost:3000/admin` (mật khẩu Demo mặc định: `hoiquan2026`)
- Kiểm thử MCP Server (`POST /api/mcp`): API key demo sẵn có là `hqt_demo_key_2026`

```bash
curl -s -X POST http://localhost:3000/api/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "Authorization: Bearer hqt_demo_key_2026" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

## Giai đoạn P0 — Discovery MCP Hội Quán thật

Không bao giờ commit URL chứa token workshop vào Git. Chạy script discovery bằng biến môi trường:

```bash
HQT_MCP_URL="https://hoiquantrading.com/mcp/<workshop-token>" npx tsx scripts/mcp-discover.ts
# Hoặc với Bun:
HQT_MCP_URL="https://hoiquantrading.com/mcp/<workshop-token>" bun scripts/mcp-discover.ts
```

## Triển khai thật (Supabase + Cloudflare Worker + Docker Tunnel)

1. **Khởi tạo Supabase:** Chạy lần lượt 2 file SQL trong `supabase/migrations/0001_init_schema.sql` và `0002_seed_data.sql` trên Supabase SQL Editor. Tạo file `.env` từ `.env.example`.
2. **Triển khai Cloudflare Worker MCP Client:**
   ```bash
   cd worker
   npm install
   wrangler secret put HQT_MCP_URL
   wrangler secret put SUPABASE_URL
   wrangler secret put SUPABASE_SERVICE_ROLE_KEY
   wrangler secret put WORKER_TRIGGER_SECRET
   wrangler deploy
   ```
3. **Chạy Web + Cloudflare Tunnel bằng Docker Compose:**
   ```bash
   docker compose --profile tunnel up -d --build
   ```

## Lưu ý bảo mật & pháp lý

- `HQT_MCP_URL` và `SUPABASE_SERVICE_ROLE_KEY` chỉ nằm trong secret của Cloudflare Worker; trình duyệt độc giả không bao giờ gọi MCP trực tiếp.
- Nội dung nhập từ MCP luôn vào trạng thái `review`, bắt buộc biên tập viên rà soát trước khi xuất bản.
- Mọi trang có số liệu thị trường đều hiển thị tuyên bố miễn trừ khuyến nghị đầu tư.
