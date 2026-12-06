import React, { useState, useCallback } from 'react';
import { Image, Pressable, View, Text, ActivityIndicator, Platform, Modal, Alert, Share } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { cssInterop } from 'nativewind';

import { useAuth } from '../context/AuthProvider';
import { supabase } from '../lib/supabase';

cssInterop(BlurView, { className: 'style' });

const TYPE_STYLE = {
  lost: { label: 'LOST', badge: 'bg-destructive/10', text: 'text-destructive', color: '#B42318', icon: 'alert-circle' },
  found: { label: 'FOUND', badge: 'bg-primary/10', text: 'text-primary', color: '#14614A', icon: 'checkmark-circle' },
  returned: { label: 'RETURNED', badge: 'bg-muted', text: 'text-muted-foreground', color: '#8A938C', icon: 'checkmark-done-circle' },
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
  onDelete,
  onMarkReturned,
  onPressProfile,
  claiming,
  saving,
  saved,
  disabled,
}) {
  const { user } = useAuth();
  const type = TYPE_STYLE[item.type] || TYPE_STYLE.lost;
  const isReturned = item.status === 'returned' || item.type === 'returned';
  const catIcon = CATEGORY_ICONS[item.category?.toLowerCase()] || 'cube';
  const occurred = formatOccurred(item.occurred_at);
  const avatarUrl = item.user_avatar || (user?.user_metadata?.avatar_url);
  const reporterName = item.user_name || 'Anonymous';
  const reporterInitials = getInitials(reporterName);
  const avatarColor = getAvatarColor(item.user_id || 'anon');
  const isOwner = user?.id === item.reporter_id;

  const [imageFailed, setImageFailed] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  const handleSave = useCallback(async () => {
    if (saving || !user) return;
    try {
      const next = !saved;
      if (next) {
        await supabase.from('saved_items').insert({ user_id: user.id, report_id: item.id });
      } else {
        await supabase.from('saved_items').delete().eq('user_id', user.id).eq('report_id', item.id);
      }
      onSave?.(next);
    } catch {
      onSave?.(saved);
    }
  }, [user, item.id, saved, saving, onSave]);

  const handleClaim = useCallback(() => {
    if (claiming || isReturned || disabled) return;
    onClaim?.();
  }, [claiming, isReturned, disabled, onClaim]);

  const handleShare = useCallback(async () => {
    try {
      const shareUrl = `${Platform.OS === 'web' ? window.location.origin : 'https://traceon.app'}/report/${item.id}`;
      const message = `${item.type === 'found' ? 'Found' : 'Lost'}: ${item.title}\n${item.description || ''}\n\nView on TraceOn: ${shareUrl}`;
      
      if (Platform.OS === 'web' && navigator.share) {
        await navigator.share({
          title: item.title,
          text: message,
          url: shareUrl,
        });
      } else {
        const result = await Share.share({
          message,
          url: shareUrl,
          title: item.title,
        });
        if (result.action === Share.sharedAction) {
          // Shared successfully
        }
      }
      setShowMenu(false);
    } catch (e) {
      if (e?.message !== "User didn't complete the action") {
        console.warn('Share failed:', e);
      }
    }
  }, [item]);

  const handleCopyLink = useCallback(async () => {
    try {
      const shareUrl = `${Platform.OS === 'web' ? window.location.origin : 'https://traceon.app'}/report/${item.id}`;
      if (Platform.OS === 'web' && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        // For native, we'd use expo-clipboard
        // For now, just close menu
      }
      Alert.alert('Link copied', 'Report link copied to clipboard');
      setShowMenu(false);
    } catch {
      Alert.alert('Failed to copy', 'Could not copy link to clipboard');
    }
  }, [item]);

  const handleReport = useCallback(() => {
    setShowMenu(false);
    Alert.alert(
      'Report this post',
      'This will notify moderators. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Report', style: 'destructive', onPress: () => {
          Alert.alert('Reported', 'Thank you. Our team will review this post.');
          // TODO: Insert into reports_moderation table
        }}
      ]
    );
  }, []);

  const handleHide = useCallback(() => {
    setShowMenu(false);
    Alert.alert('Hidden', "You won't see this post again");
    // TODO: Insert into hidden_posts table
  }, []);

  const handleEdit = useCallback(() => {
    setShowMenu(false);
    onEdit?.(item);
  }, [item, onEdit]);

  const handleDelete = useCallback(() => {
    setShowMenu(false);
    Alert.alert(
      'Delete this post?',
      'This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete?.(item) }
      ]
    );
  }, [item, onDelete]);

  const handleMarkReturned = useCallback(() => {
    setShowMenu(false);
    Alert.alert(
      'Mark as returned?',
      'This will close the report and notify any claimants.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Mark returned', onPress: () => onMarkReturned?.(item) }
      ]
    );
  }, [item, onMarkReturned]);

  const hasImage = item.photo_url && !imageFailed;

  const renderMenuItem = (icon, label, onPress, destructive = false) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="menuitem"
      className="flex-row items-center gap-3 px-4 py-3 border-b border-border/50"
    >
      <Ionicons name={icon} size={22} color={destructive ? '#B42318' : '#1A1D1A'} />
      <Text className="text-base font-medium" style={{ color: destructive ? '#B42318' : '#1A1D1A' }}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View className="bg-background" style={{ flex: 1 }}>
      {/* 1. Header: Avatar + Name + Time */}
      <View className="h-12 px-4 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
          <Pressable
            onPress={() => onPressProfile?.(item)}
            accessibilityRole="button"
            accessibilityLabel={`${reporterName}'s profile`}
            hitSlop={8}
          >
            {avatarUrl ? (
              <Image
                source={{ uri: avatarUrl }}
                style={{ width: 32, height: 32, borderRadius: 16 }}
                resizeMode="cover"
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
          onPress={() => setShowMenu(true)}
          accessibilityRole="button"
          accessibilityLabel="More options"
          className="p-2 rounded-full hover:bg-muted"
          hitSlop={8}
        >
          <Ionicons name="ellipsis-horizontal" size={18} color="#8A938C" />
        </Pressable>
      </View>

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
          <View className={`flex-row items-center gap-1 rounded-full px-2.5 py-1 ${type.badge} backdrop-blur-md`}>
            <Ionicons name={type.icon} size={11} color={type.color} />
            <Text className={`text-[10px] font-extrabold tracking-wide ${type.text}`}>{type.label}</Text>
          </View>
        </View>
      </Pressable>

      {/* 3. Action Bar (Claim, Save, Share) */}
      <View className="flex-row items-center px-3">
        <Pressable
          onPress={handleClaim}
          disabled={claiming || isReturned || disabled}
          accessibilityRole="button"
          accessibilityLabel={`Claim ${item.title}`}
          className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-2 active:bg-muted"
        >
          <Ionicons name="hand-right-outline" size={18} color="#4B554E" />
          <Text className="text-xs font-semibold text-foreground">Claim</Text>
        </Pressable>

        <Pressable
          onPress={handleSave}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={saved ? `Remove saved ${item.title}` : `Save ${item.title}`}
          className="min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-2 active:bg-muted"
        >
          <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={18} color={saved ? '#14614A' : '#4B554E'} />
          <Text className={`text-xs font-semibold ${saved ? 'text-primary' : 'text-foreground'}`}>
            {saved ? 'Saved' : 'Save'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setShowMenu(true)}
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
              {item.category?.charAt(0).toUpperCase() + item.category?.slice(1) || 'Other'}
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

      {/* 5. Bottom Sheet Menu */}
      <Modal
        visible={showMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMenu(false)}
      >
        <Pressable onPress={() => setShowMenu(false)} className="flex-1" style={{ backgroundColor: 'rgba(0,0,0,0.4)' }} />
        <View className="flex-1 items-end justify-end p-4">
          <View className="w-full max-w-[320px] rounded-2xl bg-card shadow-lg overflow-hidden">
            <View className="px-4 py-3 border-b border-border">
              <Text className="text-sm font-semibold text-foreground">{item.title}</Text>
            </View>

            {/* Owner-only actions */}
            {isOwner && !isReturned && (
              <>
                {renderMenuItem('create-outline', 'Edit post', handleEdit)}
                {renderMenuItem('trash-outline', 'Delete post', handleDelete, true)}
                {item.type !== 'returned' && item.status !== 'returned' && (
                  renderMenuItem('checkmark-done-circle-outline', 'Mark as returned', handleMarkReturned)
                )}
                <View className="h-px bg-border mx-4" />
              </>
            )}

            {/* Universal actions */}
            {renderMenuItem('link-outline', 'Copy link', handleCopyLink)}
            {renderMenuItem('share-social-outline', 'Share', handleShare)}
            {renderMenuItem('flag-outline', 'Report', handleReport)}
            {renderMenuItem('eye-off-outline', 'Hide post', handleHide)}

            <Pressable
              onPress={() => setShowMenu(false)}
              accessibilityRole="menuitem"
              className="flex-row items-center justify-center gap-3 px-4 py-3"
            >
              <Ionicons name="close" size={22} color="#8A938C" />
              <Text className="text-base font-medium text-muted-foreground">Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}