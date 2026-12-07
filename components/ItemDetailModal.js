import React, { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { BlurView } from 'expo-blur'
import { cssInterop } from 'nativewind'

import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthProvider'

cssInterop(BlurView, { className: 'style' })

const TYPE_STYLE = {
  lost: {
    label: 'LOST',
    badge: 'bg-destructive/10',
    text: 'text-destructive',
    color: '#B42318',
    icon: 'alert-circle',
  },
  found: {
    label: 'FOUND',
    badge: 'bg-primary/10',
    text: 'text-primary',
    color: '#14614A',
    icon: 'checkmark-circle',
  },
}

const CATEGORY_ICON = {
  electronics: 'phone-portrait-outline',
  ids: 'card-outline',
  wallets: 'wallet-outline',
  bags: 'bag-handle-outline',
  books: 'book-outline',
  others: 'cube-outline',
}

function categoryIcon(category) {
  const key = String(category || '').toLowerCase()
  if (key.includes('electronic')) return CATEGORY_ICON.electronics
  if (key.includes('id')) return CATEGORY_ICON.ids
  if (key.includes('wallet')) return CATEGORY_ICON.wallets
  if (key.includes('bag')) return CATEGORY_ICON.bags
  if (key.includes('book')) return CATEGORY_ICON.books
  return CATEGORY_ICON.others
}

function timeAgo(value) {
  if (!value) return ''
  const then = new Date(value).getTime()
  if (Number.isNaN(then)) return ''
  const mins = Math.max(1, Math.round((Date.now() - then) / 60000))
  if (mins < 60) return `${mins}m ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(value).toLocaleDateString()
}

function formatDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/**
 * Blurred-backdrop detail sheet for a single map pin.
 * Shows the item photo when the report has one, otherwise a category tile.
 */
export default function ItemDetailModal({
  item,
  visible,
  onClose,
  onClaim,
  claiming = false,
  claimStatus = null,
  claimed = false,
  isClaimed = false,
}) {
  const { session } = useAuth()
  const [imageFailed, setImageFailed] = useState(false)
  const [lastItemId, setLastItemId] = useState(item?.id)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [userClaimStatus, setUserClaimStatus] = useState(null)

  // Reset the failed-image flag when the shown report changes.
  if (item?.id !== lastItemId) {
    setLastItemId(item?.id)
    setImageFailed(false)
    setSaved(false)
    setUserClaimStatus(null)
  }

  const userId = session?.user?.id
  const itemId = item?.id

  // A parent-provided status (optimistic update) wins; otherwise fall back to
  // what the database says. `rejected` claims are ignored so a declined item
  // can be claimed again. A report already approved or handed back is closed
  // to new claims for everyone.
  const reportClosed =
    item?.status === 'claimed' || item?.status === 'returned';
  const resolvedClaimStatus =
    claimStatus ||
    userClaimStatus ||
    (isClaimed || claimed || reportClosed ? 'approved' : null)

  useEffect(() => {
    let active = true
    if (!userId || !itemId) {
      return () => {
        active = false
      }
    }

    Promise.all([
      supabase
        .from('saved_reports')
        .select('report_id')
        .eq('user_id', userId)
        .eq('report_id', itemId),
      supabase
        .from('claims')
        .select('status')
        .eq('claimant_id', userId)
        .eq('report_id', itemId)
        .neq('status', 'rejected')
        .maybeSingle(),
    ]).then(([{ data: savedData }, { data: claimData }]) => {
      if (active) {
        setSaved(Boolean(savedData?.length))
        setUserClaimStatus(claimData?.status || null)
      }
    })

    return () => {
      active = false
    }
  }, [itemId, userId])

  async function toggleSaved() {
    if (!userId || !itemId || saving) return

    const next = !saved
    setSaved(next)
    setSaving(true)

    const { error } = next
      ? await supabase
          .from('saved_reports')
          .insert({ user_id: userId, report_id: itemId })
      : await supabase
          .from('saved_reports')
          .delete()
          .eq('user_id', userId)
          .eq('report_id', itemId)

    setSaving(false)
    if (error) setSaved(!next)
  }

  if (!item) return null

  const type = TYPE_STYLE[item.type] || TYPE_STYLE.lost
  const photo = item.photo_url || item.photoUrl || null
  const showPhoto = Boolean(photo) && !imageFailed

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View className="flex-1">
        <BlurView
          intensity={Platform.OS === 'web' ? 60 : 46}
          tint="dark"
          className="absolute inset-0"
        />
        {/* Dark wash on top of the blur so the card always reads clearly. */}
        <Pressable
          onPress={onClose}
          className="absolute inset-0 bg-foreground/40"
        />

        <View
          className="flex-1 justify-end p-3.5"
          pointerEvents="box-none"
        >
          <View className="max-h-[88%] overflow-hidden rounded-[28px] bg-card">
            {/* ---------------- photo / placeholder ---------------- */}
            <View className="h-[210px] bg-secondary">
              {showPhoto ? (
                <Image
                  source={{ uri: photo }}
                  className="h-full w-full"
                  resizeMode="cover"
                  onError={() => setImageFailed(true)}
                />
              ) : (
                <View className="flex-1 items-center justify-center bg-secondary">
                  <View className="h-[76px] w-[76px] items-center justify-center rounded-3xl bg-card/75">
                    <Ionicons
                      name={categoryIcon(item.category)}
                      size={36}
                      color={type.color}
                    />
                  </View>
                  <Text className="mt-2.5 text-[11px] font-semibold text-muted-foreground">
                    No photo attached
                  </Text>
                </View>
              )}

              <Pressable
                onPress={toggleSaved}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel={saved ? 'Remove from saved' : 'Save item'}
                accessibilityState={{ selected: saved }}
                className={`absolute right-[58px] top-3 h-9 w-9 items-center justify-center rounded-full ${
                  saved ? 'bg-primary' : 'bg-foreground/55'
                } ${saving ? 'opacity-70' : ''}`}
              >
                <Ionicons
                  name={saved ? 'bookmark' : 'bookmark-outline'}
                  size={17}
                  color="#FFFFFF"
                />
              </Pressable>

              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close details"
                className="absolute right-3 top-3 h-9 w-9 items-center justify-center rounded-full bg-foreground/55"
              >
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>

              <View
                className={`absolute left-3.5 top-3.5 flex-row items-center gap-1.5 rounded-full px-2.5 py-1 ${type.badge}`}
              >
                <Ionicons name={type.icon} size={12} color={type.color} />
                <Text
                  className={`text-[10px] font-extrabold tracking-wide ${type.text}`}
                >
                  {type.label}
                </Text>
              </View>
            </View>

            {/* ---------------- details ---------------- */}
            <ScrollView showsVerticalScrollIndicator={false}>
              <View className="p-[18px] pt-4">
                <Text className="text-[21px] font-bold tracking-tight text-foreground">
                  {item.title}
                </Text>

                <View className="mt-2 flex-row flex-wrap items-center gap-2">
                  {item.category ? (
                    <View className="flex-row items-center gap-1 rounded-full bg-muted px-2.5 py-1">
                      <Ionicons
                        name={categoryIcon(item.category)}
                        size={12}
                        color="#4B554E"
                      />
                      <Text className="text-[11px] font-semibold text-muted-foreground">
                        {item.category}
                      </Text>
                    </View>
                  ) : null}
                  {item.reporter_name ? (
                    <View className="flex-row items-center gap-1 rounded-full bg-muted px-2.5 py-1">
                      <Ionicons
                        name="person-outline"
                        size={12}
                        color="#4B554E"
                      />
                      <Text className="text-[11px] font-semibold text-muted-foreground">
                        {item.reporter_name}
                      </Text>
                    </View>
                  ) : null}
                  {item.created_at ? (
                    <View className="flex-row items-center gap-1 rounded-full bg-muted px-2.5 py-1">
                      <Ionicons
                        name="time-outline"
                        size={12}
                        color="#4B554E"
                      />
                      <Text className="text-[11px] font-semibold text-muted-foreground">
                        {timeAgo(item.created_at)}
                      </Text>
                    </View>
                  ) : null}
                  {item.occurred_at ? (
                    <View className="flex-row items-center gap-1 rounded-full bg-muted px-2.5 py-1">
                      <Ionicons
                        name="calendar-outline"
                        size={12}
                        color="#4B554E"
                      />
                      <Text className="text-[11px] font-semibold text-muted-foreground">
                        Happened {formatDate(item.occurred_at)}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View className="my-3.5 h-px bg-border" />

                <Text className="text-[10px] font-extrabold tracking-widest text-muted-foreground">
                  DESCRIPTION
                </Text>
                <Text className="mt-1.5 text-sm leading-5 text-foreground/80">
                  {item.description?.trim()
                    ? item.description
                    : 'No extra description was added for this report.'}
                </Text>

                <Text className="mt-4 text-[10px] font-extrabold tracking-widest text-muted-foreground">
                  LOCATION
                </Text>
                <View className="mt-2 flex-row items-center gap-2.5">
                  <View className="h-[34px] w-[34px] items-center justify-center rounded-full bg-secondary">
                    <Ionicons name="location" size={16} color="#14614A" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[13px] font-semibold text-foreground">
                      {item.place || 'Dropped pin on campus map'}
                    </Text>
                    <Text className="mt-px text-[11px] text-muted-foreground">
                      {Number(item.lat).toFixed(5)},{' '}
                      {Number(item.lon).toFixed(5)}
                    </Text>
                  </View>
                </View>

                {/* Claim state: Pending until the finder approves, then Claimed */}
                {resolvedClaimStatus === 'pending' ? (
                  <View className="mt-[18px] h-[50px] flex-row items-center justify-center gap-2 rounded-2xl bg-[#FDF3E3]">
                    <Ionicons name="time-outline" size={17} color="#B45309" />
                    <Text className="text-sm font-bold text-[#B45309]">
                      Pending — waiting for approval
                    </Text>
                  </View>
                ) : resolvedClaimStatus === 'approved' ? (
                  <View className="mt-[18px] h-[50px] flex-row items-center justify-center gap-2 rounded-2xl bg-primary/10">
                    <Ionicons name="checkmark-circle" size={17} color="#14614A" />
                    <Text className="text-sm font-bold text-primary">
                      Claimed — approved
                    </Text>
                  </View>
                ) : (
                  <Pressable
                    onPress={onClaim}
                    disabled={claiming}
                    className={`mt-[18px] h-[50px] flex-row items-center justify-center gap-2 rounded-2xl bg-primary ${
                      claiming ? 'opacity-90' : 'active:opacity-90'
                    }`}
                  >
                    {claiming ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <>
                        <Ionicons
                          name={item.type === 'found' ? 'hand-left-outline' : 'hand-right-outline'}
                          size={17}
                          color="#FFFFFF"
                        />
                        <Text className="text-sm font-bold text-primary-foreground">
                          {item.type === 'found' ? 'This might be mine' : 'I found this'}
                        </Text>
                      </>
                    )}
                  </Pressable>
                )}

                <Pressable
                  onPress={onClose}
                  className="mt-2 h-10 items-center justify-center"
                >
                  <Text className="text-[13px] font-semibold text-muted-foreground">
                    Close
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </View>
    </Modal>
  )
}