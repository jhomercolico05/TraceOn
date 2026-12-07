import React, { useState, useCallback } from 'react';
import { Image, Pressable, View, Text, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { cssInterop } from 'nativewind';

import { useAuth } from '../context/AuthProvider';
import { shareReport, copyReportLink } from '../lib/shareReport';

cssInterop(BlurView, { className: 'style' });

const TYPE_STYLE = {
  lost: { label: 'LOST', badge: 'bg-destructive', text: 'text-white', color: '#FFFFFF', icon: 'alert-circle' },
  found: { label: 'FOUND', badge: 'bg-primary', text: 'text-white', color: '#FFFFFF', icon: 'checkmark-circle' },
  returned: { label: 'RETURNED', badge: 'bg-foreground/70', text: 'text-white', color: '#FFFFFF', icon: 'checkmark-done-circle' },
};

const CATEGORY_ICONS = {
  electronics: 'phone-portrait',
  keys: 'key',
  bags: 'bag-handle',
  wallet: 'wallet',
  id: 'card',
  documents: 'document-text',
  jewelry: 'diamond',
  clothing: 'shirt',
  books: 'book',
  accessories: 'glasses',
  sports: 'basketball',
  tech: 'laptop',
  other: 'cube',
};

function formatRelative(iso) {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  const mins = Math.max(1, Math.round((Date.now() - then) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatOccurred(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function getInitials(name) {
  if (!name) return '?';
  return name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
}

const avatarColors = ['#14614A', '#1E7A5E', '#2A9474', '#B42318', '#C93A2E', '#7C3AED', '#6D28D9', '#DB2777', '#BE185D'];

function getAvatarColor(id) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return avatarColors[hash % avatarColors.length];
}

export default function PostCard({
  item,
  onPressImage,
  onClaim,
  onSave,
  onShare,
  onEdit,
  onReport,
  claiming,
  saving,
  saved,
  disabled,
  onDelete,
  onHide,
  claimStatus,
  isClaimed,
}) {
  const { user, profile } = useAuth();
  const type = TYPE_STYLE[item.type] || TYPE_STYLE.lost;
  const catIcon = CATEGORY_ICONS[item.category?.toLowerCase()] || 'cube';
  const occurred = formatOccurred(item.occurred_at);
  const ownerId = item.reporter_id || item.user_id;
  const isOwnPost = Boolean(user?.id && ownerId && user.id === ownerId);
  const isReturned = item.status === 'returned' || item.type === 'returned';
  // A claim is only "Claimed" after the finder approves it. Until then it is
  // "Pending" so the community wall matches what the database says.
  const resolvedClaimStatus =
    claimStatus || (isClaimed ? 'approved' : null) || (item.claimed ? 'approved' : null);
  const isPendingClaim = resolvedClaimStatus === 'pending';
  // A report the finder already approved (or handed back) is closed to new
  // claims even for viewers who never claimed it themselves.
  const reportClosed =
    item.status === 'claimed' || item.status === 'returned' || item.type === 'returned';
  const isClaimedLocal =
    resolvedClaimStatus === 'approved' || resolvedClaimStatus === 'completed' || reportClosed;
  // Use the reporter's denormalized avatar. Only fall back to the signed-in
  // user's own photo for their own posts so other people never show the
  // viewer's picture.
  const avatarUrl =
    item.user_avatar ||
    (isOwnPost ? profile?.avatar_url || user?.user_metadata?.avatar_url || null : null);
  const reporterName = item.user_name || 'Anonymous';
  const reporterInitials = getInitials(reporterName);
  const avatarColor = getAvatarColor(item.user_id || 'anon');

  const [imageFailed, setImageFailed] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    setConfirmingDelete(false);
  }, []);

  const handleDelete = useCallback(async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete?.(item);
      closeMenu();
    } catch {
      // Parent surfaces the error.
    } finally {
      setDeleting(false);
    }
  }, [deleting, onDelete, item, closeMenu]);

  const handleHide = useCallback(() => {
    closeMenu();
    onHide?.(item);
  }, [onHide, item, closeMenu]);

  const handleEdit = useCallback(() => {
    closeMenu();
    onEdit?.(item);
  }, [onEdit, item, closeMenu]);

  const handleReport = useCallback(() => {
    closeMenu();
    onReport?.(item);
  }, [item, onReport, closeMenu]);

  const handleCopyLink = useCallback(async () => {
    closeMenu();
    try {
      await copyReportLink(item);
      Alert.alert('Link copied', 'Report link copied to clipboard');
    } catch {
      Alert.alert('Failed to copy', 'Could not copy link to clipboard');
    }
  }, [item, closeMenu]);

  const handleSave = useCallback(() => {
    if (saving) return;
    onSave?.(!saved);
  }, [saving, saved, onSave]);

  const handleClaim = useCallback(() => {
    if (claiming || isReturned || disabled || isClaimedLocal || isPendingClaim) return;
    onClaim?.();
  }, [claiming, isReturned, disabled, isClaimedLocal, isPendingClaim, onClaim]);

  const handleShare = useCallback(async () => {
    closeMenu();
    if (onShare) {
      await onShare(item);
      return;
    }
    try {
      await shareReport(item);
    } catch {
      // Without a parent handler there is nowhere to surface the error.
    }
  }, [item, onShare, closeMenu]);

  const hasImage = item.photo_url && !imageFailed;
  const categoryLabel = item.category
    ? item.category.charAt(0).toUpperCase() + item.category.slice(1)
    : "Other";
  // A found item is claimed ("Claim"); a lost item is found by the viewer
  // ("I found this"). Keeps the community wall wording clear.
  const claimActionLabel = item.type === 'lost' ? 'I found this' : 'Claim';

  return (
    <View className="bg-background" style={{ flex: 1 }}>
      {/* 1. Header: Avatar + Name + Time */}
      <View className="h-12 px-4 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
          <Pressable
            onPress={() => {}}
            accessibilityRole="button"
            accessibilityLabel={`${reporterName}'s profile`}
            hitSlop={8}
          >
            {avatarUrl && failedAvatarUrl !== avatarUrl ? (
              <Image
                source={{ uri: avatarUrl }}
                style={{ width: 32, height: 32, borderRadius: 16 }}
                resizeMode="cover"
                onError={() => setFailedAvatarUrl(avatarUrl)}
              />
            ) : (
              <View className="h-8 w-8 rounded-full items-center justify-center" style={{ backgroundColor: avatarColor }}>
                <Text className="text-xs font-bold text-white">{reporterInitials}</Text>
              </View>
            )}
          </Pressable>
          <View className="min-w-0 flex-1">
            <Text className="text-sm font-semibold text-foreground" numberOfLines={1}>{reporterName}</Text>
            <Text className="text-[11px] text-muted-foreground" numberOfLines={1}>
              {formatRelative(item.created_at)}{item.location_name ? ` · ${item.location_name}` : ''}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => {
            setConfirmingDelete(false);
            setMenuOpen((open) => !open);
          }}
          accessibilityRole="button"
          accessibilityLabel="Post options"
          accessibilityState={{ expanded: menuOpen }}
          className="p-2 rounded-full hover:bg-muted"
          hitSlop={8}
        >
          <Ionicons name="ellipsis-horizontal" size={18} color="#8A938C" />
        </Pressable>
      </View>

      {/* Options menu */}
      {menuOpen ? (
        <>
          <Pressable
            style={[StyleSheet.absoluteFillObject, { zIndex: 40 }]}
            onPress={closeMenu}
            accessibilityLabel="Close post options"
          />
          <View
            className="absolute right-3 top-[46px] z-50 w-60 overflow-hidden rounded-2xl border border-border bg-card"
            style={{ elevation: 14, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } }}
          >
            {/* Owner-only actions */}
            {isOwnPost && !isReturned && !confirmingDelete ? (
              <>
                <Pressable
                  onPress={handleEdit}
                  accessibilityRole="button"
                  accessibilityLabel="Edit post"
                  className="flex-row items-center gap-2.5 px-4 py-3.5 active:bg-muted"
                >
                  <Ionicons name="create-outline" size={17} color="#14614A" />
                  <Text className="text-sm font-semibold text-foreground">Edit post</Text>
                </Pressable>
                <Pressable
                  onPress={() => setConfirmingDelete(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Delete post"
                  className="flex-row items-center gap-2.5 px-4 py-3.5 active:bg-muted"
                >
                  <Ionicons name="trash-outline" size={17} color="#B42318" />
                  <Text className="text-sm font-semibold text-destructive">Delete post</Text>
                </Pressable>
                <View className="h-px bg-border mx-3" />
              </>
            ) : null}

            {/* Confirm delete for owner */}
            {isOwnPost && confirmingDelete && (
              <>
                <View className="px-4 py-3">
                  <Text className="text-sm font-semibold text-foreground">Delete this post?</Text>
                  <Text className="mt-0.5 text-xs text-muted-foreground">This cannot be undone.</Text>
                </View>
                <View className="flex-row border-t border-border">
                  <Pressable
                    onPress={closeMenu}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel delete"
                    className="flex-1 items-center py-3 active:bg-muted"
                  >
                    <Text className="text-sm font-semibold text-foreground">Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleDelete}
                    disabled={deleting}
                    accessibilityRole="button"
                    accessibilityLabel="Confirm delete post"
                    className="flex-1 items-center border-l border-border py-3 active:bg-muted"
                  >
                    {deleting ? (
                      <ActivityIndicator size="small" color="#B42318" />
                    ) : (
                      <Text className="text-sm font-bold text-destructive">Delete</Text>
                    )}
                  </Pressable>
                </View>
              </>
            )}

            {/* Universal actions */}
            {!isOwnPost ? (
              <Pressable
                onPress={handleHide}
                accessibilityRole="button"
                accessibilityLabel="Hide post"
                className="flex-row items-center gap-2.5 px-4 py-3.5 active:bg-muted"
              >
                <Ionicons name="eye-off-outline" size={17} color="#4B554E" />
                <Text className="text-sm font-semibold text-foreground">Hide post</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={handleCopyLink}
              accessibilityRole="button"
              accessibilityLabel="Copy link"
              className="flex-row items-center gap-2.5 px-4 py-3.5 active:bg-muted"
            >
              <Ionicons name="link-outline" size={17} color="#4B554E" />
              <Text className="text-sm font-semibold text-foreground">Copy link</Text>
            </Pressable>

            <Pressable
              onPress={handleShare}
              accessibilityRole="button"
              accessibilityLabel="Share"
              className="flex-row items-center gap-2.5 px-4 py-3.5 active:bg-muted"
            >
              <Ionicons name="share-social-outline" size={17} color="#4B554E" />
              <Text className="text-sm font-semibold text-foreground">Share</Text>
            </Pressable>

            <Pressable
              onPress={handleReport}
              accessibilityRole="button"
              accessibilityLabel="Report post"
              className="flex-row items-center gap-2.5 px-4 py-3.5 active:bg-muted"
            >
              <Ionicons name="flag-outline" size={17} color="#B42318" />
              <Text className="text-sm font-semibold text-destructive">Report</Text>
            </Pressable>
          </View>
        </>
      ) : null}

      {/* 2. Image Section (Pressable to open detail modal) */}
      <Pressable
        onPress={onPressImage}
        accessibilityRole="button"
        accessibilityLabel={`View ${item.title} details`}
        className="relative w-full bg-secondary"
        style={{ flex: 1 }}
      >
        {hasImage ? (
          <>
            <Image
              source={{ uri: item.photo_url }}
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' }}
              resizeMode="cover"
              onLoadEnd={() => setImageLoaded(true)}
              onError={() => setImageFailed(true)}
            />
            {!imageLoaded && (
              <View className="absolute inset-0 items-center justify-center bg-secondary">
                <ActivityIndicator color="#14614A" size="small" />
              </View>
            )}
          </>
        ) : (
          <View className="absolute inset-0 items-center justify-center p-6">
            <BlurView intensity={20} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
            <View className="h-16 w-16 items-center justify-center rounded-2xl bg-card/60 mb-2">
              <Ionicons name="image-outline" size={28} color="#8A938C" />
            </View>
            <Text className="text-xs font-medium text-muted-foreground">No photo uploaded</Text>
          </View>
        )}

        {/* Type badge overlay */}
        <View className="absolute left-3 top-3 z-10">
          <View
            className={`flex-row items-center gap-1.5 rounded-full px-3 py-1.5 ${type.badge}`}
            style={{ elevation: 4, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}
          >
            <Ionicons name={type.icon} size={13} color={type.color} />
            <Text className={`text-[11px] font-extrabold tracking-wide ${type.text}`}>{type.label}</Text>
          </View>
        </View>
      </Pressable>

      {/* 3. Action Bar (Claim, Save, Share) */}
      <View className="flex-row items-center px-3">
        {isPendingClaim ? (
          <View className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-2 bg-[#FDF3E3]">
            <Ionicons name="time-outline" size={18} color="#B45309" />
            <Text className="text-xs font-semibold text-[#B45309]">Pending</Text>
          </View>
        ) : isClaimedLocal ? (
          <View className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-2 bg-primary/10">
            <Ionicons name="checkmark-circle" size={18} color="#14614A" />
            <Text className="text-xs font-semibold text-primary">Claimed</Text>
          </View>
        ) : (
          <Pressable
            onPress={handleClaim}
            disabled={claiming || isReturned || disabled}
            accessibilityRole="button"
            accessibilityLabel={`${claimActionLabel} ${item.title}`}
            className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-2 active:bg-muted"
          >
            {claiming ? (
              <ActivityIndicator size="small" color="#4B554E" />
            ) : (
              <Ionicons name="hand-right-outline" size={18} color="#4B554E" />
            )}
            <Text className="text-xs font-semibold text-foreground">{claimActionLabel}</Text>
          </Pressable>
        )}

        <Pressable
          onPress={handleSave}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={saved ? `Remove saved ${item.title}` : `Save ${item.title}`}
          className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-2 active:bg-muted"
        >
          {saving ? (
            <ActivityIndicator size="small" color={saved ? '#14614A' : '#4B554E'} />
          ) : (
            <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={18} color={saved ? '#14614A' : '#4B554E'} />
          )}
          <Text className={`text-xs font-semibold ${saved ? 'text-primary' : 'text-foreground'}`}>
            {saved ? 'Saved' : 'Save'}
          </Text>
        </Pressable>

        <Pressable
          onPress={handleShare}
          accessibilityRole="button"
          accessibilityLabel={`Share ${item.title}`}
          className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-2 active:bg-muted"
        >
          <Ionicons name="share-social-outline" size={18} color="#4B554E" />
          <Text className="text-xs font-semibold text-foreground">Share</Text>
        </Pressable>
      </View>

      {/* 4. Caption & Details */}
      <View className="p-4 pt-3">
        <Text className="text-sm leading-5 text-foreground" numberOfLines={2}>
          <Text className="font-bold">{reporterName}</Text>{' '}
          <Text className="font-semibold text-foreground">{item.title}</Text>
          {item.description ? ` — ${item.description}` : ''}
        </Text>

        {/* Meta Chips */}
        <View className="mt-2 flex-row items-center gap-1.5 overflow-hidden">
          <View className="flex-row items-center gap-1 rounded-full bg-muted px-2.5 py-1">
            <Ionicons name={catIcon} size={11} color="#5A625D" />
            <Text className="text-[11px] font-medium text-muted-foreground">
              {categoryLabel}
            </Text>
          </View>
          {occurred && (
            <View className="flex-row items-center gap-1 rounded-full bg-muted px-2.5 py-1">
              <Ionicons name="calendar-outline" size={11} color="#5A625D" />
              <Text className="text-[11px] font-medium text-muted-foreground">{occurred}</Text>
            </View>
          )}
          {item.location_name && (
            <View className="flex-row items-center gap-1 rounded-full bg-muted px-2.5 py-1">
              <Ionicons name="location-outline" size={11} color="#5A625D" />
              <Text className="text-[11px] font-medium text-muted-foreground">{item.location_name}</Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
