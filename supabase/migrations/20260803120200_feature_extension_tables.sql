-- =============================================================================
-- 오늘뭐입지 — 기능 확장 테이블 (PRD 6.1 3~7번, 2026-08-03)
--
-- clothes와 달리 parent_id를 비정규화하지 않는다. 이 테이블들은 데이터량이
-- 아주 작아(가정당 최대 수십 행) child_id → children.parent_id 서브쿼리로도
-- RLS 성능에 문제가 없고, clothes_parent_matches_child류 트리거를 4번
-- 반복하지 않아도 된다. RLS 정책은 다음 마이그레이션(feature_extension_rls)에서 정의한다.
-- =============================================================================

-- ---------- shopping_links : 보호자가 등록한 쇼핑몰(가족 단위, 아이별 아님) ----------
create table public.shopping_links (
  id         uuid primary key default gen_random_uuid(),
  parent_id  uuid not null references public.profiles (id) on delete cascade,
  label      text not null check (char_length(label) between 1 and 40),
  url        text not null check (char_length(url) between 1 and 500),
  created_at timestamptz not null default now()
);

comment on table public.shopping_links is
  '보호자가 등록한 쇼핑몰 링크. 카탈로그/결제 연동 없이 단순 외부 링크만(PRD 9장).';

create index shopping_links_parent_id_idx on public.shopping_links (parent_id);

-- ---------- daily_messages : 날짜별 보호자 한마디(자녀별) ----------
create table public.daily_messages (
  id           uuid primary key default gen_random_uuid(),
  child_id     uuid not null references public.children (id) on delete cascade,
  message_date date not null,
  comment      text not null check (char_length(comment) between 1 and 200),
  updated_at   timestamptz not null default now(),
  unique (child_id, message_date)
);

comment on table public.daily_messages is
  '온도 기반 자동 메시지 아래 노출되는 보호자의 하루 한마디. 날짜당 1건.';

create trigger daily_messages_set_updated_at
  before update on public.daily_messages
  for each row execute function public.set_updated_at();

create index daily_messages_child_date_idx on public.daily_messages (child_id, message_date);

-- ---------- dress_code_schedule : 요일별 지정복(교복/체육복) ----------
create table public.dress_code_schedule (
  id          uuid primary key default gen_random_uuid(),
  child_id    uuid not null references public.children (id) on delete cascade,
  -- JS Date.getDay()와 동일한 규칙(0=일 ~ 6=토)을 그대로 사용해 프론트에서 변환 없이 조회한다.
  weekday     smallint not null check (weekday between 0 and 6),
  clothing_id uuid not null references public.clothes (id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (child_id, weekday)
);

comment on table public.dress_code_schedule is
  '요일당 지정복 1건. 홈 화면은 오늘 요일에 행이 있으면 일반 추천 대신 이 옷을 보여준다.';

create index dress_code_schedule_child_idx on public.dress_code_schedule (child_id);

-- ---------- daily_outfit_picks : 보호자가 오늘의 코디에 수동으로 추가한 옷 ----------
create table public.daily_outfit_picks (
  id          uuid primary key default gen_random_uuid(),
  child_id    uuid not null references public.children (id) on delete cascade,
  pick_date   date not null,
  clothing_id uuid not null references public.clothes (id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (child_id, pick_date, clothing_id)
);

comment on table public.daily_outfit_picks is
  '규칙 기반 후보와 별개로 보호자가 오늘의 코디에 직접 추가한 옷.';

create index daily_outfit_picks_child_date_idx on public.daily_outfit_picks (child_id, pick_date);
