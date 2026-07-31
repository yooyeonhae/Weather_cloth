-- =============================================================================
-- 오늘뭐입지 — 옷 사진 Storage 버킷 & 정책
--
-- 아이 사진은 민감 데이터. 버킷은 비공개(public = false)이며 조회는 signed URL로만 한다.
-- 경로 규칙: {auth.uid()}/{child_id}/{uuid}.{ext}
--   → 첫 번째 폴더명이 본인 uid와 일치하는 객체만 접근 가능.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'clothes-photos',
  'clothes-photos',
  false,
  5242880, -- 5MB. 휴대폰 사진 1장 기준. 업로드 전 클라이언트에서 리사이즈한다.
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "본인 폴더 사진 조회" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'clothes-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "본인 폴더 사진 업로드" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'clothes-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "본인 폴더 사진 수정" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'clothes-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'clothes-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "본인 폴더 사진 삭제" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'clothes-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
