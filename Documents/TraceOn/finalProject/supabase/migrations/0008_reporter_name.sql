-- 0008_reporter_name.sql
-- Show who posted a report on the map popup / detail sheet without loosening
-- the profiles RLS policy (students can only read their own profile row).
-- The name is denormalized onto reports and kept in sync by triggers.

alter table public.reports
  add column if not exists reporter_name text not null default '';

-- Backfill existing reports from their profile.
update public.reports r
set reporter_name = coalesce(nullif(btrim(p.full_name), ''), 'Student')
from public.profiles p
where p.id = r.reporter_id
  and r.reporter_name = '';

-- Fill the name on insert (and if a report is ever reassigned to another user).
-- SECURITY DEFINER so it can read profiles regardless of the caller's RLS.
create or replace function public.set_report_reporter_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select coalesce(nullif(btrim(p.full_name), ''), 'Student')
    into new.reporter_name
  from public.profiles p
  where p.id = new.reporter_id;

  if new.reporter_name is null then
    new.reporter_name := 'Student';
  end if;
  return new;
end;
$$;

drop trigger if exists reports_set_reporter_name on public.reports;
create trigger reports_set_reporter_name
  before insert or update of reporter_id, reporter_name on public.reports
  for each row execute function public.set_report_reporter_name();

-- Keep reports in sync when a student renames themselves.
create or replace function public.sync_report_reporter_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.full_name is distinct from old.full_name then
    update public.reports
       set reporter_name = coalesce(nullif(btrim(new.full_name), ''), 'Student')
     where reporter_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_sync_report_name on public.profiles;
create trigger profiles_sync_report_name
  after update of full_name on public.profiles
  for each row execute function public.sync_report_reporter_name();
