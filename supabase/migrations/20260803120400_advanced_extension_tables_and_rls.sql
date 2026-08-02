-- =============================================================================
-- 오늘뭐입지 — 추가 고도화 5종 관련 테이블 (PRD 6.2 9·12번, 2026-08-03)
-- =============================================================================

-- ---------- outfit_history : 최근 노출 이력(반복 추천 회피용) ----------
create table public.outfit_history (
  id          uuid primary key default gen_random_uuid(),
  child_id    uuid not null references public.children (id) on delete cascade,
  worn_date   date not null,
  clothing_id uuid not null references public.clothes (id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (child_id, worn_date, clothing_id)
);

comment on table public.outfit_history is
  '홈 화면이 오늘의 후보를 확정할 때마다 기록. 별도 "입었어요" 수동 입력 UI는 없다(PRD 6.2 9번).
   추천 로직은 최근 며칠 이력을 후순위로만 미루고 제외하지는 않는다.';

create index outfit_history_child_date_idx on public.outfit_history (child_id, worn_date desc);

alter table public.outfit_history enable row level security;

create policy "본인 자녀 착용이력 조회" on public.outfit_history
  for select to authenticated
  using (child_id in (select id from public.children where parent_id = auth.uid()));

create policy "본인 자녀 착용이력 기록" on public.outfit_history
  for insert to authenticated
  with check (child_id in (select id from public.children where parent_id = auth.uid()));

-- ---------- air_quality_cache : 미세먼지 API 실패 시 폴백/호출 절감용 캐시 ----------
-- weather_cache와 동일한 패턴(개인 식별 정보 없음, 좌표는 격자로 반올림).
create table public.air_quality_cache (
  lat_grid     numeric(6, 2) not null,
  lon_grid     numeric(6, 2) not null,
  observed_date date         not null,
  payload      jsonb         not null,
  fetched_at   timestamptz   not null default now(),
  primary key (lat_grid, lon_grid, observed_date)
);

comment on table public.air_quality_cache is
  '에어코리아 미세먼지 조회 캐시(PRD 6.2 12번). 쓰기는 Edge Function(service role)만. 개인 식별 정보 금지.
   날씨와 달리 실패 시 계절 기본값으로 대체하지 않는다 — 값이 없으면 UI에서 조용히 숨긴다.';

create index air_quality_cache_fetched_at_idx on public.air_quality_cache (fetched_at desc);

alter table public.air_quality_cache enable row level security;

create policy "로그인 사용자 미세먼지 캐시 조회" on public.air_quality_cache
  for select to authenticated
  using (true);
