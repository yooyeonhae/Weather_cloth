-- =============================================================================
-- 오늘뭐입지 — 기능 확장 테이블 RLS (PRD 6.1 3~7번, 2026-08-03)
--
-- shopping_links는 parent_id로 직접 판정. 나머지 3개는 child_id가 본인 자녀인지
-- children 서브쿼리로 판정한다(clothes처럼 parent_id를 비정규화하지 않았으므로).
-- =============================================================================

alter table public.shopping_links      enable row level security;
alter table public.daily_messages      enable row level security;
alter table public.dress_code_schedule enable row level security;
alter table public.daily_outfit_picks  enable row level security;

-- ---------- shopping_links ----------
create policy "본인 쇼핑 링크 조회" on public.shopping_links
  for select to authenticated
  using (parent_id = auth.uid());

create policy "본인 쇼핑 링크 등록" on public.shopping_links
  for insert to authenticated
  with check (parent_id = auth.uid());

create policy "본인 쇼핑 링크 삭제" on public.shopping_links
  for delete to authenticated
  using (parent_id = auth.uid());

-- ---------- daily_messages ----------
create policy "본인 자녀 댓글 조회" on public.daily_messages
  for select to authenticated
  using (child_id in (select id from public.children where parent_id = auth.uid()));

create policy "본인 자녀 댓글 등록" on public.daily_messages
  for insert to authenticated
  with check (child_id in (select id from public.children where parent_id = auth.uid()));

create policy "본인 자녀 댓글 수정" on public.daily_messages
  for update to authenticated
  using (child_id in (select id from public.children where parent_id = auth.uid()))
  with check (child_id in (select id from public.children where parent_id = auth.uid()));

create policy "본인 자녀 댓글 삭제" on public.daily_messages
  for delete to authenticated
  using (child_id in (select id from public.children where parent_id = auth.uid()));

-- ---------- dress_code_schedule ----------
create policy "본인 자녀 지정복 조회" on public.dress_code_schedule
  for select to authenticated
  using (child_id in (select id from public.children where parent_id = auth.uid()));

create policy "본인 자녀 지정복 등록" on public.dress_code_schedule
  for insert to authenticated
  with check (child_id in (select id from public.children where parent_id = auth.uid()));

create policy "본인 자녀 지정복 수정" on public.dress_code_schedule
  for update to authenticated
  using (child_id in (select id from public.children where parent_id = auth.uid()))
  with check (child_id in (select id from public.children where parent_id = auth.uid()));

create policy "본인 자녀 지정복 삭제" on public.dress_code_schedule
  for delete to authenticated
  using (child_id in (select id from public.children where parent_id = auth.uid()));

-- ---------- daily_outfit_picks ----------
create policy "본인 자녀 오늘픽 조회" on public.daily_outfit_picks
  for select to authenticated
  using (child_id in (select id from public.children where parent_id = auth.uid()));

create policy "본인 자녀 오늘픽 등록" on public.daily_outfit_picks
  for insert to authenticated
  with check (child_id in (select id from public.children where parent_id = auth.uid()));

create policy "본인 자녀 오늘픽 삭제" on public.daily_outfit_picks
  for delete to authenticated
  using (child_id in (select id from public.children where parent_id = auth.uid()));
