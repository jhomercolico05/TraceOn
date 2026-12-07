-- 0010_claim_decline_and_reclaim.sql
-- Fixes two claim-flow bugs:
--   1. Declining a pending claim did not move the report back to "open" when
--      the report was in "matched" (not "claimed") state.
--   2. A claimant could not re-claim an item after their claim was declined,
--      because the unique (report_id, claimant_id) constraint blocked a new row
--      and RLS blocked updating the rejected row.
-- Run in the Supabase SQL Editor after 0009_reporter_avatar.sql.

-- ---------------------------------------------------------------- lifecycle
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
    -- Recompute from the claims that remain: an approved claim keeps the item
    -- claimed, a pending one keeps it matched, otherwise it is open again.
    update public.reports
       set status = case
         when exists (
           select 1 from public.claims
            where report_id = old.report_id
              and status in ('approved', 'completed')
         ) then 'claimed'
         when exists (
           select 1 from public.claims
            where report_id = old.report_id
              and status = 'pending'
         ) then 'matched'
         else 'open'
       end::public.report_status
     where id = old.report_id
       and status in ('open', 'matched', 'claimed');
    return old;
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  -- A declined claim was re-opened by its claimant: show the item as matched
  -- again so the owner knows somebody is still asking for it.
  if new.status = 'pending' then
    update public.reports
       set status = 'matched'
     where id = new.report_id
       and status = 'open';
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
    -- Recompute from the remaining claims instead of only handling
    -- matched -> open / claimed -> open. A declined claim on a matched report
    -- must be able to put it back to open.
    update public.reports
       set status = case
         when exists (
           select 1 from public.claims
            where report_id = new.report_id
              and status in ('approved', 'completed')
              and id <> new.id
         ) then 'claimed'
         when exists (
           select 1 from public.claims
            where report_id = new.report_id
              and status = 'pending'
         ) then 'matched'
         else 'open'
       end::public.report_status
     where id = new.report_id
       and status in ('open', 'matched', 'claimed');
  end if;

  return new;
end;
$$;

drop trigger if exists claims_sync_report on public.claims;
create trigger claims_sync_report
  after insert or update or delete on public.claims
  for each row execute function public.sync_report_from_claim();

-- ---------------------------------------------------------------- re-claim
-- Let a student flip their own rejected claim back to pending so they can try
-- again after the finder declines. The unique constraint stays intact because
-- we reuse the same row rather than inserting a new one. The report must still
-- be claimable, so an item somebody else already got cannot be re-opened.
drop policy if exists claims_update_own_rejected on public.claims;
create policy claims_update_own_rejected on public.claims
  for update to authenticated
  using (
    claimant_id = auth.uid()
    and status = 'rejected'
    and exists (
      select 1 from public.reports r
      where r.id = report_id
        and r.status in ('open', 'matched')
    )
  )
  with check (
    claimant_id = auth.uid()
    and status = 'pending'
    and exists (
      select 1 from public.reports r
      where r.id = report_id
        and r.status in ('open', 'matched')
    )
  );
