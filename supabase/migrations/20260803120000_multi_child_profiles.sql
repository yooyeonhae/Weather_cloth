-- =============================================================================
-- 오늘뭐입지 — 다자녀 프로필 지원 (PRD 6.1 2번, 2026-08-03)
--
-- "부모당 아이 1명" 제약을 해제한다. 각 화면은 profiles.active_child_id로
-- 어느 아이를 보고 있는지 판단한다. 기존 데이터(부모 1명당 아이 1명)는
-- 그대로 유지되며, active_child_id는 온보딩이 끝난 사용자에 한해
-- 애플리케이션 코드가 첫 로그인 시 채워준다(여기서는 컬럼만 추가).
-- =============================================================================

drop index public.children_one_per_parent_idx;

alter table public.profiles
  add column active_child_id uuid references public.children (id) on delete set null;

comment on column public.profiles.active_child_id is
  '현재 화면에 표시 중인 자녀. null이면 프론트엔드가 children 목록의 첫 번째로 폴백한다.';
