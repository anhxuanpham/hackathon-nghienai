-- ============================================================================
-- 0001_init_schema.sql
-- Trang tin tức hàng hóa phái sinh tích hợp MCP Hội Quán Trading
-- 10 bảng (9 MVP + 1 P4 api_keys), RLS toàn bộ, tìm kiếm tiếng Việt không dấu
-- ============================================================================

create extension if not exists pgcrypto;
create extension if not exists unaccent;
create extension if not exists pg_trgm;

-- Hàm immutable bọc unaccent để dùng cho cột generated & index GIN
create or replace function public.vi_unaccent(input text)
returns text
language sql
immutable
parallel safe
as $$
  select lower(
    replace(
      replace(public.unaccent(coalesce(input, '')), 'đ', 'd'),
      'Đ', 'd'
    )
  );
$$;

-- ============================================================================
-- 1. CATEGORIES
-- ============================================================================
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 2. MEDIA (Supabase Storage; bắt buộc alt và credit)
-- ============================================================================
create table if not exists public.media (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  width int not null default 1200,
  height int not null default 675,
  alt text not null check (length(trim(alt)) > 0),
  caption text not null default '',
  credit text not null check (length(trim(credit)) > 0),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 3. AUTHORS (Byline thật, liên kết Supabase Auth & phân quyền)
-- ============================================================================
create table if not exists public.authors (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  title text not null default 'Biên tập viên',
  bio text not null default '',
  avatar_id uuid references public.media(id) on delete set null,
  user_id uuid unique references auth.users(id) on delete set null,
  role text not null default 'author' check (role in ('author', 'editor', 'admin')),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 4. ARTICLES (Thân bài JSON block, tìm kiếm tiếng Việt có/không dấu)
-- ============================================================================
create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  sapo text not null,
  body jsonb not null default '[]'::jsonb,
  cover_id uuid references public.media(id) on delete set null,
  category_id uuid not null references public.categories(id) on delete restrict,
  author_id uuid not null references public.authors(id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft', 'review', 'scheduled', 'published', 'archived')),
  is_featured boolean not null default false,
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  source text not null default 'editor' check (source in ('editor', 'mcp_import')),
  source_ref text,
  search_text text generated always as (
    public.vi_unaccent(title || ' ' || sapo)
  ) stored
);

create index if not exists idx_articles_status_published
  on public.articles (status, published_at desc);
create index if not exists idx_articles_category_published
  on public.articles (category_id, published_at desc);
create index if not exists idx_articles_author_published
  on public.articles (author_id, published_at desc);
create index if not exists idx_articles_search_trgm
  on public.articles using gin (search_text gin_trgm_ops);

-- ============================================================================
-- 5 & 6. TAGS & ARTICLE_TAGS
-- ============================================================================
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null
);

create table if not exists public.article_tags (
  article_id uuid not null references public.articles(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (article_id, tag_id)
);

create index if not exists idx_article_tags_tag on public.article_tags (tag_id);

-- ============================================================================
-- 7. MCP_TOOLS (Tool registry + circuit breaker state)
-- ============================================================================
create table if not exists public.mcp_tools (
  name text primary key,
  description text not null default '',
  input_schema jsonb not null default '{}'::jsonb,
  output_schema jsonb,
  schema_hash text not null,
  enabled boolean not null default false,
  usage text not null default 'widget' check (usage in ('widget', 'importer', 'embed')),
  schedule_minutes int not null default 5 check (schedule_minutes >= 1),
  params jsonb not null default '{}'::jsonb,
  consecutive_failures int not null default 0,
  first_failure_at timestamptz,
  circuit_open_until timestamptz,
  last_error text,
  last_synced_at timestamptz,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 8. MCP_SNAPSHOTS (Bản mới nhất + 7 ngày lịch sử; web chỉ đọc bảng này)
-- ============================================================================
create table if not exists public.mcp_snapshots (
  id bigint generated always as identity primary key,
  tool_name text not null references public.mcp_tools(name) on delete cascade,
  params_hash text not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  ok boolean not null default true
);

create index if not exists idx_mcp_snapshots_lookup
  on public.mcp_snapshots (tool_name, params_hash, fetched_at desc);
create index if not exists idx_mcp_snapshots_fetched
  on public.mcp_snapshots (fetched_at desc);

create or replace view public.mcp_latest_snapshots as
select distinct on (tool_name, params_hash)
  id,
  tool_name,
  params_hash,
  payload,
  fetched_at,
  ok
from public.mcp_snapshots
where ok = true
order by tool_name, params_hash, fetched_at desc;

-- ============================================================================
-- 9. MCP_CALL_LOGS (Giữ 7 ngày để DB gọn trong 500 MB free tier)
-- ============================================================================
create table if not exists public.mcp_call_logs (
  id bigint generated always as identity primary key,
  tool_name text not null,
  params_hash text not null,
  latency_ms int not null default 0,
  status text not null check (status in ('ok', 'error', 'timeout', 'schema_error', 'circuit_open')),
  error text,
  created_at timestamptz not null default now()
);

create index if not exists idx_mcp_call_logs_created
  on public.mcp_call_logs (created_at desc);
create index if not exists idx_mcp_call_logs_tool
  on public.mcp_call_logs (tool_name, created_at desc);

-- ============================================================================
-- 10. API_KEYS (P4 — MCP Server của site /api/mcp, chỉ đọc)
-- ============================================================================
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  key_prefix text not null,
  key_hash text not null unique,
  rate_limit int not null default 60 check (rate_limit >= 1),
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- TRIGGER cập nhật updated_at
-- ============================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_articles_updated_at on public.articles;
create trigger trg_articles_updated_at
  before update on public.articles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_mcp_tools_updated_at on public.mcp_tools;
create trigger trg_mcp_tools_updated_at
  before update on public.mcp_tools
  for each row execute function public.set_updated_at();

-- ============================================================================
-- RPC: Tìm kiếm bài viết tiếng Việt có/không dấu
-- ============================================================================
create or replace function public.search_articles(
  p_query text,
  p_category_slug text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit int default 20
)
returns table (
  id uuid,
  slug text,
  title text,
  sapo text,
  category_slug text,
  category_name text,
  author_slug text,
  author_name text,
  published_at timestamptz,
  updated_at timestamptz,
  rank real
)
language sql
stable
security invoker
as $$
  with q as (
    select public.vi_unaccent(trim(coalesce(p_query, ''))) as norm
  )
  select
    a.id,
    a.slug,
    a.title,
    a.sapo,
    c.slug as category_slug,
    c.name as category_name,
    au.slug as author_slug,
    au.name as author_name,
    a.published_at,
    a.updated_at,
    case
      when q.norm = '' then 1.0::real
      else (
        similarity(a.search_text, q.norm)
        + case when a.search_text like '%' || q.norm || '%' then 0.5 else 0 end
      )::real
    end as rank
  from public.articles a
  join public.categories c on c.id = a.category_id
  join public.authors au on au.id = a.author_id
  cross join q
  where
    (a.status = 'published' or (a.status = 'scheduled' and a.published_at <= now()))
    and (p_category_slug is null or p_category_slug = '' or c.slug = p_category_slug)
    and (p_from is null or a.published_at >= p_from)
    and (p_to is null or a.published_at <= p_to)
    and (
      q.norm = ''
      or a.search_text like '%' || q.norm || '%'
      or similarity(a.search_text, q.norm) > 0.15
    )
  order by rank desc, a.published_at desc nulls last
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- ============================================================================
-- RPC: Tự động xuất bản bài hẹn giờ (gọi từ Worker cron 5 phút)
-- ============================================================================
create or replace function public.publish_scheduled_articles()
returns int
language plpgsql
security definer
as $$
declare
  affected int;
begin
  update public.articles
  set status = 'published'
  where status = 'scheduled'
    and published_at is not null
    and published_at <= now();
  get diagnostics affected = row_count;
  return affected;
end;
$$;

-- ============================================================================
-- RPC: Dọn dẹp log & snapshot quá 7 ngày (luôn giữ snapshot mới nhất mỗi tool)
-- ============================================================================
create or replace function public.cleanup_old_mcp_data()
returns jsonb
language plpgsql
security definer
as $$
declare
  deleted_logs int;
  deleted_snapshots int;
begin
  delete from public.mcp_call_logs
  where created_at < now() - interval '7 days';
  get diagnostics deleted_logs = row_count;

  with latest_ids as (
    select distinct on (tool_name, params_hash) id
    from public.mcp_snapshots
    where ok = true
    order by tool_name, params_hash, fetched_at desc
  )
  delete from public.mcp_snapshots
  where fetched_at < now() - interval '7 days'
    and id not in (select id from latest_ids);
  get diagnostics deleted_snapshots = row_count;

  return jsonb_build_object(
    'deleted_logs', deleted_logs,
    'deleted_snapshots', deleted_snapshots
  );
end;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
create or replace function public.current_author_role()
returns text
language sql
stable
security definer
as $$
  select role from public.authors where user_id = auth.uid() limit 1;
$$;

create or replace function public.current_author_id()
returns uuid
language sql
stable
security definer
as $$
  select id from public.authors where user_id = auth.uid() limit 1;
$$;

alter table public.categories enable row level security;
alter table public.media enable row level security;
alter table public.authors enable row level security;
alter table public.articles enable row level security;
alter table public.tags enable row level security;
alter table public.article_tags enable row level security;
alter table public.mcp_tools enable row level security;
alter table public.mcp_snapshots enable row level security;
alter table public.mcp_call_logs enable row level security;
alter table public.api_keys enable row level security;

-- Categories: đọc công khai, ghi cho editor/admin
create policy "categories_public_read" on public.categories
  for select using (true);
create policy "categories_admin_write" on public.categories
  for all using (public.current_author_role() in ('editor', 'admin'));

-- Media: đọc công khai, ghi cho author/editor/admin
create policy "media_public_read" on public.media
  for select using (true);
create policy "media_staff_write" on public.media
  for all using (public.current_author_role() in ('author', 'editor', 'admin'));

-- Authors: đọc công khai, ghi cho admin
create policy "authors_public_read" on public.authors
  for select using (true);
create policy "authors_admin_write" on public.authors
  for all using (public.current_author_role() = 'admin');

-- Articles: độc giả chỉ thấy bài đã published (hoặc scheduled đã đến giờ)
create policy "articles_public_read" on public.articles
  for select using (
    status = 'published'
    or (status = 'scheduled' and published_at <= now())
    or public.current_author_role() in ('editor', 'admin')
    or (public.current_author_role() = 'author' and author_id = public.current_author_id())
  );

create policy "articles_author_insert" on public.articles
  for insert with check (
    public.current_author_role() in ('editor', 'admin')
    or (
      public.current_author_role() = 'author'
      and author_id = public.current_author_id()
      and status in ('draft', 'review')
    )
  );

create policy "articles_staff_update" on public.articles
  for update using (
    public.current_author_role() in ('editor', 'admin')
    or (
      public.current_author_role() = 'author'
      and author_id = public.current_author_id()
      and status in ('draft', 'review')
    )
  )
  with check (
    public.current_author_role() in ('editor', 'admin')
    or (
      public.current_author_role() = 'author'
      and author_id = public.current_author_id()
      and status in ('draft', 'review')
    )
  );

create policy "articles_editor_delete" on public.articles
  for delete using (public.current_author_role() in ('editor', 'admin'));

-- Tags & Article Tags
create policy "tags_public_read" on public.tags
  for select using (true);
create policy "tags_staff_write" on public.tags
  for all using (public.current_author_role() in ('author', 'editor', 'admin'));

create policy "article_tags_public_read" on public.article_tags
  for select using (true);
create policy "article_tags_staff_write" on public.article_tags
  for all using (public.current_author_role() in ('author', 'editor', 'admin'));

-- MCP Tools: chỉ admin đọc/ghi (Worker dùng service role key bypass RLS)
create policy "mcp_tools_admin_all" on public.mcp_tools
  for all using (public.current_author_role() = 'admin');

-- MCP Snapshots: đọc công khai các snapshot ok = true để render trang chủ & /thi-truong
create policy "mcp_snapshots_public_read" on public.mcp_snapshots
  for select using (ok = true or public.current_author_role() = 'admin');
create policy "mcp_snapshots_admin_write" on public.mcp_snapshots
  for all using (public.current_author_role() = 'admin');

-- MCP Call Logs: chỉ admin xem
create policy "mcp_call_logs_admin_read" on public.mcp_call_logs
  for select using (public.current_author_role() = 'admin');

-- API Keys (P4): chỉ admin quản lý
create policy "api_keys_admin_all" on public.api_keys
  for all using (public.current_author_role() = 'admin');
