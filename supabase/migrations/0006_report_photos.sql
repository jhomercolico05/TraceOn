-- 0006_report_photos.sql
-- Adds an optional photo to a report and the storage bucket that holds them.
-- Run in Supabase SQL Editor (or `supabase db push`) after 0005_views.sql.

-- ---------------------------------------------------------------- column
alter table public.reports
  add column if not exists photo_url text;

comment on column public.reports.photo_url is
  'Public URL of the item photo in the report-photos bucket.';

-- ---------------------------------------------------------------- bucket
insert into storage.buckets (id, name, public)
values ('report-photos', 'report-photos', true)
on conflict (id) do update set public = true;

-- Public read, but only the signed-in owner may write inside their own folder:
--   report-photos/<user-id>/<timestamp>.jpg
drop policy if exists report_photos_read on storage.objects;
create policy report_photos_read on storage.objects
  for select
  using (bucket_id = 'report-photos');

drop policy if exists report_photos_insert_own on storage.objects;
create policy report_photos_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'report-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists report_photos_delete_own on storage.objects;
create policy report_photos_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'report-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
