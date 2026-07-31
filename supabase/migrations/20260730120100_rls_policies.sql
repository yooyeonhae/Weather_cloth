-- =============================================================================
-- 오늘뭐입지 — RLS 정책
--
-- 원칙 (CLAUDE.md 개인정보 처리):
--   - 아이 사진/위치는 민감 데이터. 보호자 본인 계정 데이터만 조회/수정 가능.
--   - anon 역할에는 어떤 정책도 부여하지 않는다. 전부 authenticated 대상.
--   - 정책이 하나도 없는 테이블/동작은 서비스 롤(Edge Function)만 접근 가능하다.
-- =============================================================================

alter table public.profiles      enable row level security;
alter table public.children      enable row level security;
alter table public.clothes       enable row level security;
alter table public.weather_cache enable row level security;

-- ---------- profiles ----------
-- 본인 행만. delete 정책은 두지 않는다(계정 삭제는 auth.users 삭제 시 cascade).
create policy "본인 프로필 조회" on public.profiles
  for select to authenticated
  using (id = auth.uid());

create policy "본인 프로필 생성" on public.profiles
  for insert to authenticated
  with check (id = auth.uid());

create policy "본인 프로필 수정" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ---------- children ----------
create policy "본인 아이 조회" on public.children
  for select to authenticated
  using (parent_id = auth.uid());

create policy "본인 아이 생성" on public.children
  for insert to authenticated
  with check (parent_id = auth.uid());

create policy "본인 아이 수정" on public.children
  for update to authenticated
  using (parent_id = auth.uid())
  with check (parent_id = auth.uid());

create policy "본인 아이 삭제" on public.children
  for delete to authenticated
  using (parent_id = auth.uid());

-- ---------- clothes ----------
-- parent_id 기준으로 판정. child_id 정합성은 clothes_parent_matches_child 트리거가 보장한다.
create policy "본인 옷 조회" on public.clothes
  for select to authenticated
  using (parent_id = auth.uid());

create policy "본인 옷 등록" on public.clothes
  for insert to authenticated
  with check (parent_id = auth.uid());

create policy "본인 옷 수정" on public.clothes
  for update to authenticated
  using (parent_id = auth.uid())
  with check (parent_id = auth.uid());

create policy "본인 옷 삭제" on public.clothes
  for delete to authenticated
  using (parent_id = auth.uid());

-- ---------- weather_cache ----------
-- 읽기만 허용. 쓰기 정책이 없으므로 insert/update는 service role(Edge Function)만 가능하다.
create policy "로그인 사용자 날씨 캐시 조회" on public.weather_cache
  for select to authenticated
  using (true);
