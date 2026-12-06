import React, { useState, useCallback } from 'react';
import { Image, Pressable, View, Text, ActivityIndicator, Platform } from 'react-native';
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

  const [imageFailed, setImageFailed] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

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
    if (Platform.OS === 'web' && navigator.share) {
      await navigator.share({
        title: item.title,
        text: item.description,
        url: window.location.href,
      });
    } else {
      onShare?.();
    }
  }, [item, onShare]);

  const hasImage = item.photo_url && !imageFailed;

  return (
    <View className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm mb-4">
      {/* 1. Header: Avatar + Name + Time */}
      <View className="h-12 px-4 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
          <Pressable
            onPress={() => {}}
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
        className="w-full relative bg-secondary"
        style={{ aspectRatio: 4 / 5 }}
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
      <View className="flex-row items-center px-3 py-2 border-b border-border">
        <Pressable
          onPress={handleClaim}
          disabled={claiming || isReturned || disabled}
          accessibilityRole="button"
          accessibilityLabel="Claim item"
          className="flex-1 flex-row items-center justify-center gap-1.5 p-2 rounded-xl active:bg-muted"
        >
          <Ionicons name="hand-right-outline" size={18} color="#4B554E" />
          <Text className="text-xs font-semibold text-foreground">Claim</Text>
        </Pressable>

        <Pressable
          onPress={handleSave}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Save item"
          className="flex-1 flex-row items-center justify-center gap-1.5 p-2 rounded-xl active:bg-muted"
        >
          <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={18} color={saved ? '#14614A' : '#4B554E'} />
          <Text className={`text-xs font-semibold ${saved ? 'text-primary' : 'text-foreground'}`}>
            {saved ? 'Saved' : 'Save'}
          </Text>
        </Pressable>

        <Pressable
          onPress={handleShare}
          accessibilityRole="button"
          accessibilityLabel="Share item"
          className="flex-1 flex-row items-center justify-center gap-1.5 p-2 rounded-xl active:bg-muted"
        >
          <Ionicons name="share-social-outline" size={18} color="#4B554E" />
          <Text className="text-xs font-semibold text-foreground">Share</Text>
        </Pressable>
      </View>

      {/* 4. Caption & Details */}
      <View className="p-4 pt-3">
        <Text className="text-sm leading-5 text-foreground mb-1.5">
          <Text className="font-bold">{reporterName}</Text>{' '}
          <Text className="font-semibold text-foreground">{item.title}</Text>
          {item.description ? ` — ${item.description}` : ''}
        </Text>

        {/* Meta Chips */}
        <View className="mt-2 flex-row flex-wrap items-center gap-1.5">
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

        {/* Primary CTA Button */}
        <Pressable
          onPress={handleClaim}
          disabled={claiming || isReturned || disabled}
          accessibilityRole="button"
          accessibilityLabel={isReturned ? 'Item returned' : item.type === 'found' ? 'Contact finder' : 'Claim this item'}
          className={`mt-3 h-11 flex-row items-center justify-center gap-2 rounded-2xl font-bold text-sm ${
            isReturned
              ? 'border border-border bg-card text-foreground opacity-50'
              : 'bg-primary active:opacity-90'
          } ${claiming ? 'opacity-70' : ''}`}
        >
          {claiming ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Ionicons
              name={isReturned ? 'checkmark-done-circle' : item.type === 'found' ? 'chatbubble-outline' : 'arrow-forward-outline'}
              size={16}
              color={isReturned ? '#1A1D1A' : '#FFFFFF'}
            />
          )}
          <Text className={`text-sm font-bold ${isReturned ? 'text-foreground' : 'text-primary-foreground'}`}>
            {isReturned ? 'Returned' : item.type === 'found' ? 'Contact finder' : 'Claim this item'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
