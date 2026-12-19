-- ============================================================================
-- 0002_seed_data.sql
-- Dữ liệu khởi tạo chuẩn cho Hội Quán Trading (chuyên mục, tác giả, tag, MCP mẫu)
-- ============================================================================

insert into public.categories (slug, name, description, sort_order) values
  ('thi-truong-tin', 'Thị trường', 'Diễn biến tổng hợp các sở giao dịch hàng hóa liên thông MXV.', 1),
  ('nong-san', 'Nông sản', 'Đậu tương, ngô, lúa mì CBOT và báo cáo cung cầu USDA.', 2),
  ('nang-luong', 'Năng lượng', 'Dầu thô WTI, Brent, khí tự nhiên NYMEX và quyết định OPEC+.', 3),
  ('kim-loai', 'Kim loại', 'Bạc COMEX, đồng LME/COMEX, bạch kim và quặng sắt.', 4),
  ('phan-tich', 'Phân tích', 'Nhận định kỹ thuật, cơ bản và cấu trúc kỳ hạn hàng hóa phái sinh.', 5),
  ('kien-thuc', 'Kiến thức', 'Quy chế giao dịch MXV, quản trị ký quỹ và phòng vệ giá doanh nghiệp.', 6),
  ('hoi-quan', 'Hội Quán', 'Hoạt động cộng đồng, bản tin chuyên đề và cập nhật hệ thống Hội Quán × SGC.', 7)
on conflict (slug) do nothing;

insert into public.authors (slug, name, title, bio, role) values
  ('nguyen-minh-khoi', 'Nguyễn Minh Khôi', 'Trưởng ban Biên tập Hàng hóa', '11 năm theo dõi thị trường năng lượng và nông sản CBOT/NYMEX, nguyên chuyên viên phân tích tại Sở Giao dịch Hàng hóa.', 'admin'),
  ('tran-thu-ha', 'Trần Thu Hà', 'Biên tập viên Nông sản & Nguyên liệu', 'Chuyên phân tích chuỗi cung ứng cà phê Tây Nguyên, đậu tương Nam Mỹ và báo cáo WASDE định kỳ.', 'editor'),
  ('le-quoc-bao', 'Lê Quốc Bảo', 'Chuyên viên Phân tích Kim loại & Vĩ mô', 'Tập trung vào tương quan lợi suất trái phiếu Mỹ, chỉ số DXY với giá bạc và đồng COMEX.', 'author'),
  ('ban-bien-tap-hqt', 'Ban Biên tập Hội Quán', 'Tổ Dữ liệu & Nghiệp vụ', 'Tổng hợp và kiểm chứng dữ liệu định kỳ từ hệ thống Terminal Hội Quán Trading trước khi xuất bản.', 'editor')
on conflict (slug) do nothing;

insert into public.tags (slug, name) values
  ('mxv-index', 'MXV-Index'),
  ('dau-wti', 'Dầu WTI'),
  ('dau-brent', 'Dầu Brent'),
  ('ca-phe-robusta', 'Cà phê Robusta'),
  ('ca-phe-arabica', 'Cà phê Arabica'),
  ('dau-tuong', 'Đậu tương CBOT'),
  ('bac-comex', 'Bạc COMEX'),
  ('dong-comex', 'Đồng COMEX'),
  ('usda-wasde', 'USDA WASDE'),
  ('opec-plus', 'OPEC+'),
  ('ky-quy-mxv', 'Ký quỹ MXV')
on conflict (slug) do nothing;

-- Đăng ký sẵn bộ tool mẫu để minh họa cấu trúc; khi chạy P0 Discovery Worker sẽ đồng bộ từ endpoint thật
insert into public.mcp_tools (name, description, input_schema, schema_hash, enabled, usage, schedule_minutes, params, last_synced_at) values
  (
    'get_market_overview',
    'Lấy bảng giá tổng hợp các hợp đồng hàng hóa phái sinh chủ lực liên thông MXV (Nông sản, Năng lượng, Kim loại, Nguyên liệu công nghiệp).',
    '{"type":"object","properties":{"group":{"type":"string","enum":["all","nong-san","nang-luong","kim-loai","nguyen-lieu"]}}}'::jsonb,
    'demo_hash_market_overview_v1',
    true,
    'widget',
    5,
    '{"group":"all"}'::jsonb,
    now()
  ),
  (
    'get_mxv_index',
    'Lấy chỉ số MXV-Index và tổng giá trị giao dịch toàn sở theo phiên.',
    '{"type":"object","properties":{}}'::jsonb,
    'demo_hash_mxv_index_v1',
    true,
    'widget',
    5,
    '{}'::jsonb,
    now()
  ),
  (
    'get_commodity_quote',
    'Tra cứu chi tiết một mã hợp đồng hàng hóa (giá mở cửa, cao nhất, thấp nhất, khối lượng, kỳ hạn) để chèn vào bài viết.',
    '{"type":"object","required":["symbol"],"properties":{"symbol":{"type":"string"}}}'::jsonb,
    'demo_hash_commodity_quote_v1',
    true,
    'embed',
    5,
    '{"symbol":"CLEF27"}'::jsonb,
    now()
  ),
  (
    'get_daily_market_brief',
    'Kéo bản tin tổng hợp diễn biến đầu phiên từ Terminal Hội Quán để tạo bài nháp trạng thái review chờ biên tập duyệt.',
    '{"type":"object","properties":{"session":{"type":"string","enum":["morning","evening"]}}}'::jsonb,
    'demo_hash_daily_brief_v1',
    true,
    'importer',
    60,
    '{"session":"morning"}'::jsonb,
    now()
  )
on conflict (name) do nothing;
