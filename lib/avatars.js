import { supabase } from "./supabase";

// Avatars live at report-photos/<user-id>/avatar-<timestamp>.<ext>. Reports
// cannot join profiles (students may only read their own profile row), so the
// avatar URL is denormalized onto reports when the database has been migrated.
// Until then, fall back to the public bucket listing.
const avatarCache = new Map();

export async function resolveReporterAvatar(userId, { force = false } = {}) {
  if (!userId) return null;
  if (!force && avatarCache.has(userId)) return avatarCache.get(userId);

  try {
    const { data, error } = await supabase.storage
      .from("report-photos")
      .list(userId, { limit: 100, search: "avatar-" });

    if (error) {
      avatarCache.set(userId, null);
      return null;
    }

    const latest = (data || [])
      .filter((file) => file.name?.startsWith("avatar-"))
      .sort(
        (a, b) =>
          new Date(b.updated_at || b.created_at || 0) -
          new Date(a.updated_at || a.created_at || 0),
      )[0];

    if (!latest) {
      avatarCache.set(userId, null);
      return null;
    }

    const { data: publicUrl } = supabase.storage
      .from("report-photos")
      .getPublicUrl(`${userId}/${latest.name}`);

    const url = publicUrl?.publicUrl || null;
    avatarCache.set(userId, url);
    return url;
  } catch {
    avatarCache.set(userId, null);
    return null;
  }
}

/**
 * Fills `user_avatar` on reports that don't have the denormalized value yet.
 * Runs the lookups in parallel and caches them for the session.
 */
export async function attachReporterAvatars(items, { force = false } = {}) {
  const missingIds = [
    ...new Set(
      items.filter((item) => !item.user_avatar && item.user_id).map((item) => item.user_id),
    ),
  ];

  if (missingIds.length === 0) return items;

  const resolved = new Map(
    await Promise.all(
      missingIds.map(async (id) => [id, await resolveReporterAvatar(id, { force })]),
    ),
  );

  return items.map((item) =>
    item.user_avatar ? item : { ...item, user_avatar: resolved.get(item.user_id) || null },
  );
}
