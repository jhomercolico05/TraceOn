-- 0009_reporter_avatar.sql
-- Show each reporter's profile photo on the community wall without loosening
-- the profiles RLS policy (students can only read their own profile row).
-- The avatar URL is denormalized onto reports and kept in sync by triggers.
-- Run in the Supabase SQL Editor after 0008_reporter_name.sql.

alter table public.reports
  add column if not exists reporter_avatar text;

comment on column public.reports.reporter_avatar is
  'Public URL of the reporter profile photo, denormalized so the community wall can show it.';

-- Backfill existing reports from their profile.
update public.reports r
set reporter_avatar = p.avatar_url
from public.profiles p
where p.id = r.reporter_id
  and r.reporter_avatar is distinct from p.avatar_url;

-- Fill the avatar on insert (and if a report is ever reassigned to another user).
-- SECURITY DEFINER so it can read profiles regardless of the caller's RLS.
create or replace function public.set_report_reporter_avatar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select p.avatar_url
    into new.reporter_avatar
  from public.profiles p
  where p.id = new.reporter_id;

  return new;
end;
$$;

drop trigger if exists reports_set_reporter_avatar on public.reports;
create trigger reports_set_reporter_avatar
  before insert or update of reporter_id, reporter_avatar on public.reports
  for each row execute function public.set_report_reporter_avatar();

-- Keep reports in sync when a student changes their profile photo.
create or replace function public.sync_report_reporter_avatar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.avatar_url is distinct from old.avatar_url then
    update public.reports
       set reporter_avatar = new.avatar_url
     where reporter_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_sync_report_avatar on public.profiles;
create trigger profiles_sync_report_avatar
  after update of avatar_url on public.profiles
  for each row execute function public.sync_report_reporter_avatar();
