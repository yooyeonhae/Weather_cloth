-- set_updated_at은 트리거 전용이지만 search_path가 고정돼 있지 않아 advisor가 WARN을 낸다.
alter function public.set_updated_at() set search_path = '';

-- handle_new_user / enforce_clothes_parent_matches_child는 트리거로만 호출되도록 설계됐다.
-- SECURITY DEFINER 함수가 public 스키마에 있으면 PostgREST가 기본적으로 anon/authenticated에게
-- RPC 엔드포인트로 노출한다 - 트리거 실행에는 EXECUTE 권한이 필요 없으므로 안전하게 회수한다.
revoke execute on function public.handle_new_user() from public;
revoke execute on function public.handle_new_user() from anon, authenticated;

revoke execute on function public.enforce_clothes_parent_matches_child() from public;
revoke execute on function public.enforce_clothes_parent_matches_child() from anon, authenticated;
