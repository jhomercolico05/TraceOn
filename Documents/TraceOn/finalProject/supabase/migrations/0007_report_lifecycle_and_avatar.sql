-- 0007_report_lifecycle_and_avatar.sql
-- Adds the profile avatar URL and keeps reports.status in sync with their claims.
-- Run in the Supabase SQL Editor after 0006_report_photos.sql.

-- ---------------------------------------------------------------- avatar
alter table public.profiles
  add column if not exists avatar_url text;

comment on column public.profiles.avatar_url is
  'Public URL of the profile photo in the report-photos bucket.';

-- ---------------------------------------------------------------- lifecycle
-- A report's status should reflect what is happening with its claims:
--   open    -> no claims yet
--   matched -> at least one pending claim
--   claimed -> a claim was approved
--   returned-> the item was handed over
-- Manual owner actions (mark returned) still win because these updates only
-- move a report forward from the statuses they target.

create or replace function public.sync_report_from_claim()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.reports
       set status = 'matched'
     where id = new.report_id
       and status = 'open';
    return new;
  end if;

  if tg_op = 'DELETE' then
    -- Withdrawing the last pending claim puts the report back in the pool.
    if not exists (
      select 1 from public.claims
       where report_id = old.report_id
         and status = 'pending'
    ) then
      update public.reports
         set status = 'open'
       where id = old.report_id
         and status = 'matched';
    end if;
    return old;
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status = 'approved' then
    update public.reports
       set status = 'claimed'
     where id = new.report_id
       and status in ('open', 'matched');
  elsif new.status = 'completed' then
    update public.reports
       set status = 'returned'
     where id = new.report_id
       and status <> 'closed';
  elsif new.status = 'rejected' then
    update public.reports
       set status = case
         when exists (
           select 1 from public.claims
            where report_id = new.report_id
              and status = 'pending'
         ) then 'matched'
         else 'open'
       end
     where id = new.report_id
       and status = 'claimed'
       and not exists (
         select 1 from public.claims
          where report_id = new.report_id
            and status in ('approved', 'completed')
            and id <> new.id
       );
  end if;

  return new;
end;
$$;

drop trigger if exists claims_sync_report on public.claims;
create trigger claims_sync_report
  after insert or update or delete on public.claims
  for each row execute function public.sync_report_from_claim();
