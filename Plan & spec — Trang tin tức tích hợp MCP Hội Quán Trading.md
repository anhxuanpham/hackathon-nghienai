# Plan & spec — Trang tin tức tích hợp MCP Hội Quán Trading

19 thg 12, 2026 · @William

## Tổng quan

Xây một trang tin tức về thị trường hàng hóa phái sinh, nội dung do người biên tập viết, còn dữ liệu thị trường được kéo về từ MCP server của Hội Quán Trading qua một lớp MCP client chạy phía server. Ước lượng MVP: khoảng 6 tuần cho 1 dev fullstack.

**Đã kiểm tra được về endpoint (19/12/2026)**

- Gọi GET vào endpoint trả về JSON-RPC 2.0 với lỗi `Not Acceptable: Client must accept text/event-stream`. Nghĩa là server dùng transport **Streamable HTTP** theo spec MCP: client phải POST, gửi header `Accept: application/json, text/event-stream`, bắt đầu bằng `initialize`.
- `hoiquantrading.com` là “Terminal System Trading Hàng Hóa Phái Sinh MXV” của Hội Quán × SGC, có đăng nhập ID/mật khẩu/Passkey và các khu `/admin`, `/app`.
- Chưa lấy được danh sách tool (`tools/list`): môi trường làm việc của mình không được POST tới host này. Vì vậy bước đầu tiên của dự án là discovery (giai đoạn P0).

**Giả định**

- Độc giả là trader hàng hóa phái sinh ở Việt Nam, đọc chủ yếu trên điện thoại, chỉ cần tiếng Việt.
- Đoạn mã hex cuối URL là token của workshop, được xử lý như một secret.
- “Hỗ trợ MCP” hiểu theo hai chiều: site là **MCP client** dùng tool của Hội Quán (MVP), và site tự mở **MCP server** để agent AI tra cứu tin (giai đoạn sau).

**Ràng buộc từ ban tổ chức:** stack bắt buộc gồm Next.js, Bun, Supabase, Docker và Cloudflare; tận dụng serverless và gói miễn phí, mục tiêu chi phí vận hành 0 đồng/tháng. Khoản có thể phải trả duy nhất là tên miền, nếu ban tổ chức không cấp sẵn.

## Phạm vi

MVP tập trung vào đọc tin và hiển thị dữ liệu từ MCP; mọi thứ cần tài khoản độc giả để sau.

**Trong MVP**

- Trang chủ, chuyên mục, tag, trang bài viết, trang tác giả, tìm kiếm tiếng Việt (có/không dấu).
- CMS cho biên tập: soạn bài, lưu nháp, duyệt, hẹn giờ đăng, quản lý ảnh.
- MCP client: gọi tool của Hội Quán theo lịch, lưu snapshot, hiển thị thành khối dữ liệu trên trang; nhập nội dung từ MCP thành bài nháp chờ duyệt.
- Trang quản trị MCP: xem danh sách tool, bật/tắt, cấu hình lịch gọi và tham số, xem log lỗi.
- SEO cơ bản: sitemap, RSS, Open Graph, schema `NewsArticle`.

**Ngoài MVP**

- Tài khoản độc giả, bình luận, paywall, thông báo đẩy, app di động.
- MCP server của site (đưa vào giai đoạn P4).
- Bài tự sinh bằng AI và tự đăng: không làm. Nội dung từ MCP luôn qua người duyệt.

## Kiến trúc

*Diagram: Web sau Cloudflare Tunnel, MCP gọi qua Worker serverless, dữ liệu ở Supabase (Kiến trúc · Cloudflare, Docker, Supabase, Worker cron, MCP Hội Quán)*

Mọi request từ ngoài đi qua Cloudflare rồi vào container Next.js bằng Tunnel. Riêng việc gọi MCP Hội Quán do một Worker serverless làm theo lịch và ghi vào Supabase, nên web vẫn hiển thị snapshot cuối khi MCP lỗi.

## Tích hợp MCP

Trình duyệt của độc giả không bao giờ gọi MCP trực tiếp: một worker gọi theo lịch, lưu snapshot vào DB, trang web chỉ đọc snapshot. Nhờ vậy token không lộ, trang vẫn hiển thị khi MCP sập, và lưu lượng đọc không đổ dồn lên server Hội Quán.

### MCP client (kết nối tới Hội Quán)

**Kết nối**

- Chạy trong một **Cloudflare Worker có Cron Trigger** (serverless, gói free). Web Next.js không chứa code gọi MCP.
- SDK: `@modelcontextprotocol/sdk` (TypeScript), `Client` + `StreamableHTTPClientTransport`; bật cờ `nodejs_compat` của Workers.
- URL lưu dạng secret của Worker (`wrangler secret put HQT_MCP_URL`), không có trong repo hay ở phía web.
- Vòng đời: `initialize` → `notifications/initialized` → `tools/list` → `tools/call`. Giữ header `Mcp-Session-Id` server trả về; nhận 404 thì khởi tạo phiên mới. Mỗi lần cron chạy mở một phiên, gọi hết các tool đến hạn, rồi đóng.
- Ghi kết quả vào Supabase bằng service role key (cũng lưu dạng secret), gộp nhiều snapshot vào một lần `upsert` để không vượt giới hạn 50 subrequest mỗi lần chạy của gói free.
- Nếu server trả 401 kèm metadata OAuth: chuyển sang luồng OAuth của spec MCP (SDK có sẵn), token lưu mã hóa trong Supabase.

**Tool registry**

- Một cron riêng chạy mỗi 6 giờ: gọi `tools/list`, lưu `name`, `description`, `inputSchema`, `outputSchema` vào bảng `mcp_tools` kèm hash schema.
- Schema đổi thì tự tắt tool đó và báo admin, tránh render dữ liệu sai cấu trúc.
- Admin bật từng tool và chọn một trong ba cách dùng bên dưới.

**Ba cách dùng tool**

| Cách dùng | Khi nào gọi | Kết quả trên site |
| --- | --- | --- |
| Khối dữ liệu (widget) | Theo lịch, mặc định 5 phút, admin chỉnh được | Bảng/danh sách trên trang chủ hoặc trang Thị trường, ghi “Cập nhật lúc HH:mm” |
| Nhập bài (importer) | Theo lịch hoặc bấm tay | Bài nháp trạng thái `review`, biên tập sửa rồi mới đăng |
| Chèn vào bài | Khi lưu bài, sau đó theo lịch | Block “Dữ liệu MCP” trong trình soạn, tham số cố định do biên tập chọn |

**Xử lý kết quả và lỗi**

- Ưu tiên `structuredContent`; chỉ có `content` dạng text thì lưu nguyên văn, hiển thị dạng text thuần.
- Validate kết quả với `outputSchema` (nếu có) bằng zod; sai thì giữ snapshot cũ.
- Timeout 10 giây, retry 3 lần (1s, 4s, 16s). Lỗi liên tục 5 phút thì ngắt gọi tool đó 15 phút và cảnh báo.
- Kết quả có `isError: true` được ghi log như lỗi, không ghi đè snapshot.
- Mọi lần gọi ghi vào `mcp_call_logs`: tool, hash tham số, thời gian phản hồi, trạng thái.

### MCP server của site (P4)

Endpoint `/api/mcp`, Streamable HTTP, stateless, chỉ đọc. Xác thực bằng API key qua header `Authorization: Bearer`, giới hạn 60 request/phút mỗi key.

| Tool | Tham số | Trả về |
| --- | --- | --- |
| `list_latest` | `category?`, `limit` (mặc định 10, tối đa 50) | Tiêu đề, sapo, URL, thời gian đăng |
| `search_articles` | `query`, `category?`, `from?`, `to?`, `limit` | Danh sách bài khớp, xếp theo độ liên quan |
| `get_article` | `slug` | Toàn văn bài dạng Markdown + metadata |
| `list_categories` | không | Danh sách chuyên mục |

Resource kèm theo: `article://{slug}` trả toàn văn bài.

## Mô hình dữ liệu

Chín bảng chính trên Supabase Postgres, tất cả bật Row Level Security (đọc công khai chỉ bài đã đăng, ghi theo vai trò trong Supabase Auth); nội dung bài lưu dạng block JSON để vừa render web vừa xuất Markdown cho MCP server.

| Bảng | Trường chính | Ghi chú |
| --- | --- | --- |
| `articles` | `id`, `slug`, `title`, `sapo`, `body` (JSON block), `cover_id`, `category_id`, `author_id`, `status`, `published_at`, `updated_at`, `source`, `source_ref` | `status`: draft / review / scheduled / published / archived. `source`: editor hoặc mcp\_import |
| `categories` | `id`, `slug`, `name`, `order` | Một bài thuộc một chuyên mục |
| `tags`, `article_tags` | `id`, `slug`, `name` | Nhiều-nhiều với bài |
| `authors` | `id`, `slug`, `name`, `bio`, `avatar_id` | Byline thật, có trang tác giả; thêm cột user\_id nối với tài khoản Supabase Auth và cột role (author / editor / admin) |
| `media` | `id`, `url`, `width`, `height`, `alt`, `caption`, `credit` | File nằm trong Supabase Storage. Bắt buộc `alt` và `credit` |
| `mcp_tools` | `name`, `description`, `input_schema`, `output_schema`, `schema_hash`, `enabled`, `usage`, `schedule`, `params` | `usage`: widget / importer / embed |
| `mcp_snapshots` | `tool_name`, `params_hash`, `payload` (jsonb), `fetched_at`, `ok` | Trang web chỉ đọc bảng này; giữ bản mới nhất cộng 7 ngày lịch sử |
| `mcp_call_logs` | `tool_name`, `params_hash`, `latency_ms`, `status`, `error`, `created_at` | Giữ 7 ngày, để cả DB nằm gọn trong 500 MB của gói free |

P4 thêm bảng `api_keys` (`id`, `name`, `key_hash`, `rate_limit`, `last_used_at`, `revoked_at`) cho MCP server của site.

## Cấu trúc trang

Mười trang công khai cộng khu quản trị; trang nào cũng render sẵn ở server để tải nhanh và tốt cho SEO.

| Đường dẫn | Nội dung | Render |
| --- | --- | --- |
| `/` | 1 tin chính lớn, cột tin mới theo giờ, dải dữ liệu thị trường từ MCP, các chuyên mục xếp khối | ISR, làm mới 60 giây |
| `/[chuyen-muc]` | Danh sách bài của chuyên mục, phân trang | ISR 60 giây |
| `/[chuyen-muc]/[slug]` | Bài viết: kicker, tiêu đề, sapo, byline, giờ đăng/cập nhật, thân bài, tin liên quan | ISR, làm mới khi sửa bài |
| `/thi-truong` | Toàn bộ khối dữ liệu từ MCP | ISR 60 giây |
| `/tag/[slug]` | Bài theo tag | ISR |
| `/tac-gia/[slug]` | Tiểu sử + bài của tác giả | ISR |
| `/tim-kiem?q=` | Kết quả tìm kiếm, lọc theo chuyên mục và thời gian | SSR |
| `/gioi-thieu`, `/mien-tru-trach-nhiem` | Thông tin ban biên tập, miễn trừ khuyến nghị đầu tư | Tĩnh |
| `/rss.xml`, `/sitemap.xml` | Feed và sitemap, có sitemap riêng cho tin mới | Route handler |
| `/admin` | Trang quản trị tự xây trong Next.js, đăng nhập bằng Supabase Auth: bài, chuyên mục, media, tác giả, MCP tools, log | Riêng, cần đăng nhập |

Chuyên mục gợi ý, cần chốt với ban biên tập: Thị trường, Nông sản, Năng lượng, Kim loại, Phân tích, Kiến thức, Hội Quán.

## Hướng UI/UX

Site phải trông như một tờ báo tài chính do người làm, không như một landing page SaaS. Chuẩn tham chiếu là cách sắp chữ của FT, Reuters, The Economist và mật độ thông tin của CafeF: chữ là chính, đường kẻ thay cho card, số liệu chính xác từng phút.

### Những thứ không được dùng

- Gradient tím–xanh, nền mesh, glassmorphism, viền phát sáng, dark mode neon.
- Lưới 3 card bằng nhau bo góc lớn đổ bóng; badge viên thuốc trên mọi thứ.
- Icon hoặc emoji đứng trước mỗi tiêu đề; icon lấp lánh ✨ kiểu “AI”.
- Theme mặc định của shadcn/ui, Inter cho toàn bộ trang, màu slate/zinc mặc định của Tailwind.
- Ảnh minh họa sinh bằng AI, ảnh stock người cười nhìn màn hình.
- Hiệu ứng fade-in khi cuộn, chữ chạy marquee, số đếm tăng dần.
- Copy sáo rỗng: “Khám phá”, “Nâng tầm”, “Tương lai của…”, “Mở khóa…”.

### Chữ

| Vai trò | Font | Lý do |
| --- | --- | --- |
| Tiêu đề, sapo | Source Serif 4 (hoặc Literata) | Serif báo chí, dấu tiếng Việt đặt đúng |
| Thân bài, giao diện | Be Vietnam Pro | Thiết kế cho tiếng Việt, dễ đọc trên điện thoại |
| Giá, số liệu, giờ | Be Vietnam Pro với `font-variant-numeric: tabular-nums` | Cột số thẳng hàng, không nhảy khi cập nhật |

Thang cỡ chữ: 14 / 16 / 18 (thân bài) / 22 / 30 / 44 px, dòng thân bài tối đa khoảng 70 ký tự. Kicker chuyên mục viết hoa nhỏ, giãn chữ nhẹ, màu nhấn.

### Màu

| Token | Mã | Dùng cho |
| --- | --- | --- |
| `paper` | #F7F4EC | Nền trang, tông giấy ấm |
| `ink` | #1A1A17 | Chữ chính |
| `ink-2` | #5C5A52 | Byline, giờ, chú thích |
| `rule` | #D9D4C7 | Đường kẻ 1px giữa các tin |
| `accent` | #8A6600 | Kicker, gạch dưới link khi hover; vàng đồng lấy từ nhận diện Hội Quán, chỉnh tối để đạt tương phản AA trên nền giấy |
| `up` | #1E7A46 | Giá tăng, luôn kèm dấu + và ▲ |
| `down` | #B3261E | Giá giảm, luôn kèm dấu − và ▼ |

Mỗi trang chỉ có một màu nhấn; xanh/đỏ chỉ xuất hiện trên số liệu. Mã màu vàng cần chốt lại với file brand gốc.

### Bố cục và chi tiết

- Lưới 12 cột, chia bất đối xứng: tin chính 8 cột + cột tin mới 4 cột. Phân cấp bằng cỡ chữ và vị trí, không bằng khung.
- Bo góc 0–2px, không đổ bóng. Phân tách bằng đường kẻ mảnh và khoảng trắng.
- Dải giá đầu trang kiểu terminal: tĩnh, dạng bảng, ghi rõ giờ cập nhật và nguồn.
- Giờ đăng chính xác “10:26, 19/12/2026” thay vì “2 giờ trước”; bài sửa ghi thêm “Cập nhật 11:05”.
- Ảnh chụp thật hoặc biểu đồ thật, luôn có chú thích và nguồn; bài không có ảnh tốt thì để chữ, không nhét ảnh cho đủ.
- Chuyển động gần như bằng 0: chỉ gạch dưới khi hover và focus rõ cho bàn phím.
- Copy viết như biên tập viên: cụ thể, có số, không slogan. Nút bấm ghi đúng việc: “Xem bảng giá”, không phải “Khám phá ngay”.

### Quy trình giữ chất riêng

- [ ] Dựng design token (màu, chữ, khoảng cách) trước khi viết component nào.
- [ ] Wireframe bằng nội dung thật (tiêu đề, giá thật), không dùng lorem ipsum.
- [ ] Tự viết component, không dùng theme UI kit nguyên bản; thư viện không style (Radix primitives) cho phần tương tác là được.
- [ ] Review từng màn với danh sách “không được dùng” ở trên trước khi merge.
- [ ] Cho 3–5 trader thật đọc thử bản thiết kế trên điện thoại, hỏi họ có thấy giống “trang AI” không.

## Tech stack

Dùng đúng năm công nghệ ban tổ chức yêu cầu, tất cả trên gói miễn phí: Next.js chạy bằng Bun trong Docker, ra internet qua Cloudflare Tunnel; việc gọi MCP chạy serverless trên Cloudflare Workers; dữ liệu, đăng nhập và ảnh nằm trên Supabase.

| Việc | Công nghệ | Hạn mức gói free cần chú ý | Chi phí |
| --- | --- | --- | --- |
| Frontend + backend | Next.js (App Router) | ISR cho trang tin, route handler cho RSS, sitemap, `/api/mcp` | 0 đ |
| Runtime, quản lý thư viện | Bun | `bun install`, `bun --bun next build`; image nền `oven/bun` | 0 đ |
| Database, Auth, lưu ảnh | Supabase (Postgres + Auth + Storage) | 500 MB DB/project, 1 GB file, 5 GB egress, 50.000 MAU; tự tạm dừng nếu ít hoạt động 7 ngày; không có backup tự động | 0 đ |
| Gọi MCP theo lịch | Cloudflare Workers + Cron Triggers | 100.000 request/ngày, 5 cron/tài khoản, 10 ms CPU và 50 subrequest mỗi lần chạy, Worker tối đa 3 MB | 0 đ |
| Đóng gói, triển khai web | Docker Compose: `web` (Next.js trên Bun) + `cloudflared` | Chạy trên máy sẵn có của đội hoặc một VM miễn phí; chỉ cần \~1 GB RAM | 0 đ |
| Đưa web ra internet | Cloudflare Tunnel | Không mở port, không cần IP tĩnh, IP máy chủ không lộ | 0 đ |
| Domain, DNS, SSL, CDN, bảo mật | Cloudflare (gói Free) | Cache trang tin ở edge, WAF managed rules, 1 rule rate limiting | 0 đ |
| CI/CD | GitHub Actions + `wrangler deploy` | Build image Docker, deploy Worker, dump DB hằng ngày | 0 đ |
| Giám sát | Cloudflare Web Analytics, Sentry (gói free) | Lượt đọc không dùng cookie; lỗi web và Worker | 0 đ |
| Tên miền | Đăng ký qua Cloudflare Registrar hoặc nhà đăng ký khác | Khoản phí duy nhất, trừ khi ban tổ chức cấp sẵn | Phí tên miền |

**Vì sao không đưa Next.js lên Workers luôn:** gói free giới hạn Worker 3 MB, bản build Next.js qua OpenNext thường vượt mức này. Docker + Tunnel đúng stack BTC và không tốn phí; nếu bundle đo được dưới 3 MB thì có thể chuyển web sang Workers và bỏ máy chạy Docker.

**Giữ trong gói free:** cron ghi snapshot 5 phút/lần giúp project Supabase luôn có hoạt động nên không bị tạm dừng. Dùng 3 trong 5 cron: snapshot 5 phút, registry 6 giờ, dọn log hằng ngày. Cloudflare cache trang tin 60 giây nên phần lớn lượt đọc không chạm tới máy chạy Docker hay Supabase.

Nguồn hạn mức: [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits), [Supabase pricing](https://supabase.com/pricing), [Supabase project pausing](https://supabase.com/docs/guides/platform/project-pausing).

## Bảo mật và vận hành

Nguyên tắc chính: token MCP chỉ nằm ở server, dữ liệu từ MCP luôn được coi là không tin cậy, và độc giả không thể khiến site gọi MCP.

**Bảo mật**

- URL có token và service role key của Supabase chỉ nằm trong secret của Cloudflare Worker; web chỉ dùng anon key và dựa vào RLS. Biến môi trường local nằm trong file `.env` không commit; không ghi URL đầy đủ vào log. URL đã lộ qua chat hoặc tài liệu thì xin Hội Quán cấp token mới.
- Chỉ gọi tool đã được admin bật, với tham số cố định lưu trong DB. Không truyền input của độc giả vào `tools/call`.
- Nội dung từ MCP render dạng text hoặc qua sanitizer (DOMPurify, allowlist thẻ); không bao giờ `dangerouslySetInnerHTML` với dữ liệu thô.
- Admin đăng nhập bằng Supabase Auth, bật MFA; phân quyền: tác giả viết nháp, biên tập duyệt và đăng, quản trị cấu hình MCP.
- Cloudflare đứng trước mọi request: máy chạy Docker chỉ nối ra ngoài qua Tunnel nên không lộ IP, bật WAF managed rules và Bot Fight Mode. Header bảo mật: CSP chặt, HSTS, `X-Content-Type-Options`; rate limit cho `/tim-kiem` và `/api/mcp`.
- MCP server của site: chỉ đọc, chỉ trả bài đã `published`, API key lưu dạng hash, thu hồi được.

**Hiệu năng (mục tiêu trên 4G)**

- LCP dưới 2,5 giây, CLS dưới 0,1, INP dưới 200 ms.
- JavaScript tải về ở trang bài dưới 150 KB (nén); trang bài gần như toàn server component.
- Font tự host, subset Latin + Vietnamese, `font-display: swap`.

**Vận hành**

- Cảnh báo (Telegram hoặc email) khi: một tool lỗi liên tục quá 5 phút, snapshot cũ hơn 30 phút, schema tool thay đổi.
- Gói free Supabase không có backup tự động: GitHub Actions chạy supabase db dump hằng ngày, lưu 14 bản gần nhất; thử khôi phục mỗi tháng.
- Mọi trang có dữ liệu thị trường hiển thị dòng miễn trừ: thông tin tham khảo, không phải khuyến nghị đầu tư.

## Lộ trình

*Diagram: MVP trong khoảng 6 tuần, qua 3 cổng kiểm tra (Lộ trình · 5 giai đoạn, 3 cổng)*

P0 đi trước vì mọi khối dữ liệu phụ thuộc vào danh sách tool thật. P2 và P3 có thể chạy song song nếu có 2 người, rút tổng thời gian xuống khoảng 4,5 tuần.

## Rủi ro và câu hỏi mở

Rủi ro lớn nhất là chưa biết MCP của Hội Quán có những tool gì; registry dạng chung ở trên giúp phần còn lại không phụ thuộc vào điều đó.

| Rủi ro | Ảnh hưởng | Cách xử lý |
| --- | --- | --- |
| Tool của MCP không phù hợp để làm tin/dữ liệu | Phần widget và importer phải thiết kế lại | Làm P0 trước khi code giao diện dữ liệu |
| Token workshop hết hạn sau buổi workshop | Site mất nguồn dữ liệu | Hỏi Hội Quán thời hạn và endpoint chính thức; site vẫn chạy bằng snapshot cuối |
| Dữ liệu giá MXV có điều khoản cấp phép hiển thị lại | Có thể không được công khai giá realtime | Xác nhận bằng văn bản với Hội Quán/SGC; cần thì hiển thị giá trễ |
| Pháp lý trang tin tại Việt Nam | Có thể cần giấy phép, tên miền .vn và máy chủ ở Việt Nam | Bản workshop chạy trên Supabase/Cloudflare được; nếu ra mắt công khai như trang tin tổng hợp thì phải đánh giá lại nơi đặt dữ liệu theo Nghị định 147/2024 (bên dưới) |
| Server MCP chậm hoặc sập | Khối dữ liệu cũ | Snapshot + nhãn giờ cập nhật + cảnh báo |

Về pháp lý: Nghị định 147/2024/NĐ-CP có hiệu lực từ 25/12/2024, thay phần lớn quy định của Nghị định 72/2013. Trang thông tin điện tử tổng hợp cần giấy phép, phải dùng ít nhất một tên miền .vn và lưu thông tin trên máy chủ đặt tại Việt Nam; một số loại trang (ví dụ trang của doanh nghiệp về chính mình) không phải xin phép. Nếu site tự viết tin như báo thì còn chạm tới Luật Báo chí. Mình không phải luật sư; nên hỏi tư vấn trước khi ra mắt. Nguồn: [Thư viện Pháp luật](https://thuvienphapluat.vn/hoi-dap-phap-luat/tu-25122024-trang-thong-tin-dien-tu-nao-khong-phai-cap-phep-138039788.html), [LuatVietnam](https://luatvietnam.vn/linh-vuc-khac/co-nhung-loai-trang-thong-tin-dien-tu-nao-loai-trang-nao-khong-can-cap-phep-883-100184-article.html), [Hệ thống Pháp luật](https://hethongphapluat.com/phap-luat/node/14877).

**Câu hỏi mở**

- MCP có những tool nào, có cần xác thực thêm ngoài token trong URL không, giới hạn số lần gọi là bao nhiêu?
- Site mang thương hiệu Hội Quán hay thương hiệu riêng? Tên miền là gì?
- Ai viết bài, mỗi ngày bao nhiêu bài? Có cần quy trình duyệt hai cấp không?
- Có cần đăng nhập bằng tài khoản Hội Quán để xem một số nội dung không?
