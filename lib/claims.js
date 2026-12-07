import { supabase } from './supabase'

// A single place that decides what "claim state" a report has for the current
// user. The feed, map and detail sheet all read from here so they never
// disagree about whether an item is claimable, pending or already claimed.
//
// Returned values:
//   'pending'  -> a claim was sent, the finder still has to approve it
//   'approved' -> the finder approved it (the report is now claimed)
//   null       -> no active claim (never claimed, withdrawn, or declined)

/**
 * Load every active claim for a user as a Map of report_id -> status.
 * Declined claims are ignored so the item becomes claimable again.
 */
export async function fetchMyClaimStatus(userId) {
  if (!userId) return new Map()

  const { data, error } = await supabase
    .from('claims')
    .select('report_id, status')
    .eq('claimant_id', userId)
    .neq('status', 'rejected')

  if (error || !data) return new Map()

  const map = new Map()
  for (const row of data) {
    const current = map.get(row.report_id)
    if (row.status === 'approved' || row.status === 'completed') {
      map.set(row.report_id, 'approved')
    } else if (!current) {
      map.set(row.report_id, 'pending')
    }
  }
  return map
}

/**
 * Send a claim. `claims` has a unique (report_id, claimant_id) constraint, so a
 * previously declined claim cannot simply be inserted again. Instead we look up
 * the existing row first:
 *   - pending/approved -> report the current status, no duplicate write
 *   - rejected         -> flip it back to pending so the user can try again
 */
export async function sendClaim({ reportId, userId, message }) {
  if (!reportId || !userId) throw new Error('Missing claim details')

  const { data: existing, error: lookupError } = await supabase
    .from('claims')
    .select('id, status')
    .eq('report_id', reportId)
    .eq('claimant_id', userId)
    .maybeSingle()

  if (lookupError) throw lookupError

  if (existing) {
    if (existing.status === 'approved' || existing.status === 'completed') {
      return { status: 'approved' }
    }
    if (existing.status === 'pending') {
      return { status: 'pending' }
    }

    // Previously declined: re-open the same row rather than inserting a
    // duplicate (which the unique constraint would reject).
    const { error } = await supabase
      .from('claims')
      .update({
        status: 'pending',
        message,
        reviewed_by: null,
        reviewed_at: null,
      })
      .eq('id', existing.id)
      .eq('claimant_id', userId)

    if (error) throw error
    return { status: 'pending' }
  }

  const { error } = await supabase.from('claims').insert({
    report_id: reportId,
    claimant_id: userId,
    message,
  })

  if (error) {
    // Last-resort duplicate handling: treat it as already pending.
    if (/duplicate|unique/i.test(error.message)) {
      return { status: 'pending' }
    }
    throw error
  }

  return { status: 'pending' }
}
