-- =============================================================================
-- 오늘뭐입지 — 초기 스키마 (MVP / PRD 6장 Must 범위)
--
-- 범위 메모:
--   - 즐겨찾기 지역(Should)은 만들지 않는다. MVP는 profiles의 기본 지역 1개만 사용.
--     Should 착수 시 favorite_regions 테이블로 이관 (하단 주석 참고).
--   - clothes.status 컬럼은 둔다. CLAUDE.md 도메인 규칙상 세탁 대기/입을 수 없음 옷은
--     추천 후보에서 제외해야 하기 때문. 단 상태를 바꾸는 UI는 MVP에서 만들지 않는다.
--   - 다자녀 프로필은 제외 범위. children에 부모당 1행 유니크 제약으로 못 박아 둔다.
-- =============================================================================

-- ---------- Enum ----------
create type public.clothing_category as enum ('top', 'bottom', 'outer', 'shoes');
create type public.clothing_thickness as enum ('thin', 'normal', 'thick');
create type public.clothing_status as enum ('available', 'laundry', 'unavailable');
create type public.season as enum ('spring', 'summer', 'fall', 'winter');

-- ---------- 공통 트리거 함수 ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- profiles : 보호자(부모) 계정 ----------
-- auth.users와 1:1. 아이는 별도 로그인이 없으며 이 계정 하위에서만 존재한다.
create table public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  display_name         text,
  -- 날씨 조회 기준 좌표 (MVP는 지역 1개). 민감 정보이므로 RLS로만 보호되며
  -- weather_cache에는 반올림한 격자값만 저장한다.
  default_lat          numeric(8, 5) check (default_lat between -90 and 90),
  default_lon          numeric(8, 5) check (default_lon between -180 and 180),
  default_region_label text check (char_length(default_region_label) <= 60),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

comment on table public.profiles is '보호자(부모) 프로필. 최소 수집 원칙: 이름/좌표 외 개인정보 컬럼을 추가하지 않는다.';
comment on column public.profiles.default_lat is '날씨 조회 기준 위도. MVP는 지역 1개만 지원(즐겨찾기 지역은 Should).';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 회원가입 시 profiles 행 자동 생성
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'display_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- children : 아이 프로필 ----------
create table public.children (
  id         uuid primary key default gen_random_uuid(),
  parent_id  uuid not null references public.profiles (id) on delete cascade,
  nickname   text not null check (char_length(nickname) between 1 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.children is
  '아이 프로필. 생년월일 등 추가 개인정보는 수집하지 않는다(최소 수집 원칙). 닉네임만 사용.';

create trigger children_set_updated_at
  before update on public.children
  for each row execute function public.set_updated_at();

-- 다자녀 프로필은 PRD 9장 제외 범위. 이 유니크 제약이 실수로 다자녀 UI가 생기는 것을 막는다.
-- 다자녀를 지원하기로 결정하면 PRD를 먼저 갱신하고 이 인덱스를 제거하는 것이 진입점이다.
create unique index children_one_per_parent_idx on public.children (parent_id);

-- ---------- clothes : 옷 1건 ----------
create table public.clothes (
  id         uuid primary key default gen_random_uuid(),
  -- parent_id는 RLS 판정을 단순/빠르게 하려는 비정규화. child_id와의 정합성은 트리거로 보장.
  parent_id  uuid not null references public.profiles (id) on delete cascade,
  child_id   uuid not null references public.children (id) on delete cascade,
  category   public.clothing_category not null,
  thickness  public.clothing_thickness not null,
  seasons    public.season[] not null check (cardinality(seasons) between 1 and 4),
  waterproof boolean not null default false,
  status     public.clothing_status not null default 'available',
  image_path text not null check (char_length(image_path) between 1 and 400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.clothes.status is
  '추천 후보 필터용. available만 추천에 사용(CLAUDE.md 도메인 규칙). 상태 변경 UI는 Should 단계.';
comment on column public.clothes.image_path is
  'Storage 내부 경로만 저장. 공개 URL은 저장하지 않고 조회 시 signed URL을 발급한다.';

create trigger clothes_set_updated_at
  before update on public.clothes
  for each row execute function public.set_updated_at();

-- 추천 쿼리 경로: child_id + status + category
create index clothes_child_status_category_idx
  on public.clothes (child_id, status, category);
create index clothes_parent_id_idx on public.clothes (parent_id);

-- child_id의 소유자와 parent_id가 어긋나는 행을 원천 차단
create or replace function public.enforce_clothes_parent_matches_child()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid;
begin
  select c.parent_id into owner_id
  from public.children c
  where c.id = new.child_id;

  if owner_id is null then
    raise exception '존재하지 않는 child_id입니다: %', new.child_id;
  end if;

  if owner_id <> new.parent_id then
    raise exception 'parent_id가 child의 보호자와 일치하지 않습니다.';
  end if;

  return new;
end;
$$;

create trigger clothes_parent_matches_child
  before insert or update of parent_id, child_id on public.clothes
  for each row execute function public.enforce_clothes_parent_matches_child();

-- ---------- weather_cache : 날씨 API 실패 시 폴백용 ----------
-- 사용자 식별 정보를 담지 않는다. 좌표는 소수점 2자리(약 1km)로 반올림한 격자값만 저장해
-- 특정 가정의 정확한 위치가 이 테이블에 남지 않게 한다.
create table public.weather_cache (
  lat_grid      numeric(6, 2) not null,
  lon_grid      numeric(6, 2) not null,
  observed_date date          not null,
  payload       jsonb         not null,
  fetched_at    timestamptz   not null default now(),
  primary key (lat_grid, lon_grid, observed_date)
);

comment on table public.weather_cache is
  '날씨 폴백/호출 절감용 캐시. 쓰기는 Edge Function(service role)만. 개인 식별 정보 금지.';

create index weather_cache_fetched_at_idx on public.weather_cache (fetched_at desc);

-- =============================================================================
-- 보류: 즐겨찾기 지역 (PRD 6장 Should) — 이번 단계 구현 대상 아님, 설계안만 기록
--
-- create table public.favorite_regions (
--   id         uuid primary key default gen_random_uuid(),
--   parent_id  uuid not null references public.profiles (id) on delete cascade,
--   label      text not null,              -- '집', '어린이집'
--   lat        numeric(8, 5) not null,
--   lon        numeric(8, 5) not null,
--   is_default boolean not null default false,
--   created_at timestamptz not null default now()
-- );
-- 이관 경로: profiles.default_lat/lon/label → favorite_regions(is_default = true) 1행으로 복사한 뒤
--            profiles의 세 컬럼을 제거한다.
-- =============================================================================
