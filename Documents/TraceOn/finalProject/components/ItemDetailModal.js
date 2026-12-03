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

import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthProvider'

const TYPE_STYLE = {
  lost: { label: 'LOST', bg: '#FBEAE8', color: '#B42318', icon: 'alert-circle' },
  found: { label: 'FOUND', bg: '#E7F0EA', color: '#14614A', icon: 'checkmark-circle' },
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
  claimed = false,
}) {
  const { session } = useAuth()
  const [imageFailed, setImageFailed] = useState(false)
  const [lastItemId, setLastItemId] = useState(item?.id)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  // Reset the failed-image flag when the shown report changes.
  if (item?.id !== lastItemId) {
    setLastItemId(item?.id)
    setImageFailed(false)
    setSaved(false)
  }

  const userId = session?.user?.id
  const itemId = item?.id

  useEffect(() => {
    let active = true
    if (!userId || !itemId) {
      return () => {
        active = false
      }
    }

    supabase
      .from('saved_reports')
      .select('report_id')
      .eq('user_id', userId)
      .eq('report_id', itemId)
      .then(({ data }) => {
        if (active) setSaved(Boolean(data?.length))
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
      <View style={{ flex: 1 }}>
        <BlurView
          intensity={Platform.OS === 'web' ? 60 : 46}
          tint="dark"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
        {/* Dark wash on top of the blur so the card always reads clearly. */}
        <Pressable
          onPress={onClose}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(12, 20, 16, 0.42)',
          }}
        />

        <View
          style={{
            flex: 1,
            justifyContent: 'flex-end',
            padding: 14,
          }}
          pointerEvents="box-none"
        >
          <View
            style={{
              borderRadius: 28,
              overflow: 'hidden',
              backgroundColor: '#FFFFFF',
              maxHeight: '88%',
            }}
          >
            {/* ---------------- photo / placeholder ---------------- */}
            <View
              style={{
                height: 210,
                backgroundColor: '#E7F0EA',
                borderBottomLeftRadius: 0,
                borderBottomRightRadius: 0,
              }}
            >
              {showPhoto ? (
                <Image
                  source={{ uri: photo }}
                  style={{ width: '100%', height: '100%' }}
                  resizeMode="cover"
                  onError={() => setImageFailed(true)}
                />
              ) : (
                <View
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: type.bg,
                  }}
                >
                  <View
                    style={{
                      width: 76,
                      height: 76,
                      borderRadius: 24,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: 'rgba(255,255,255,0.75)',
                    }}
                  >
                    <Ionicons
                      name={categoryIcon(item.category)}
                      size={36}
                      color={type.color}
                    />
                  </View>
                  <Text
                    style={{
                      marginTop: 10,
                      fontSize: 11,
                      fontWeight: '600',
                      color: '#6B7280',
                    }}
                  >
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
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 58,
                  width: 36,
                  height: 36,
                  borderRadius: 999,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: saved
                    ? '#14614A'
                    : 'rgba(17, 24, 20, 0.55)',
                  opacity: saving ? 0.7 : 1,
                }}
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
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  width: 36,
                  height: 36,
                  borderRadius: 999,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'rgba(17, 24, 20, 0.55)',
                }}
              >
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>

              <View
                style={{
                  position: 'absolute',
                  top: 14,
                  left: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: type.bg,
                }}
              >
                <Ionicons name={type.icon} size={12} color={type.color} />
                <Text
                  style={{
                    marginLeft: 5,
                    fontSize: 10,
                    fontWeight: '800',
                    letterSpacing: 0.6,
                    color: type.color,
                  }}
                >
                  {type.label}
                </Text>
              </View>
            </View>

            {/* ---------------- details ---------------- */}
            <ScrollView
              contentContainerStyle={{ padding: 18, paddingTop: 16 }}
              showsVerticalScrollIndicator={false}
            >
              <Text
                style={{
                  fontSize: 21,
                  fontWeight: '700',
                  letterSpacing: -0.4,
                  color: '#14201B',
                }}
              >
                {item.title}
              </Text>

              <View
                style={{
                  marginTop: 8,
                  flexDirection: 'row',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                {item.category ? (
                  <View style={styles.metaChip}>
                    <Ionicons
                      name={categoryIcon(item.category)}
                      size={12}
                      color="#4B554E"
                    />
                    <Text style={styles.metaChipText}>{item.category}</Text>
                  </View>
                ) : null}
                {item.reporter_name ? (
                  <View style={styles.metaChip}>
                    <Ionicons name="person-outline" size={12} color="#4B554E" />
                    <Text style={styles.metaChipText}>{item.reporter_name}</Text>
                  </View>
                ) : null}
                {item.created_at ? (
                  <View style={styles.metaChip}>
                    <Ionicons name="time-outline" size={12} color="#4B554E" />
                    <Text style={styles.metaChipText}>
                      {timeAgo(item.created_at)}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.divider} />

              <Text style={styles.sectionLabel}>DESCRIPTION</Text>
              <Text style={styles.description}>
                {item.description?.trim()
                  ? item.description
                  : 'No extra description was added for this report.'}
              </Text>

              <Text style={[styles.sectionLabel, { marginTop: 16 }]}>
                LOCATION
              </Text>
              <View style={styles.locationRow}>
                <View style={styles.locationIcon}>
                  <Ionicons name="location" size={16} color="#14614A" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.locationTitle}>
                    {item.place || 'Dropped pin on campus map'}
                  </Text>
                  <Text style={styles.locationCoords}>
                    {Number(item.lat).toFixed(5)}, {Number(item.lon).toFixed(5)}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={claimed ? onClose : onClaim}
                disabled={claiming}
                style={({ pressed }) => [
                  styles.primaryAction,
                  (pressed || claiming) && { opacity: 0.88 },
                  claimed && { backgroundColor: '#0E4A38' },
                ]}
              >
                {claiming ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ionicons
                      name={claimed ? 'checkmark-circle' : 'hand-left-outline'}
                      size={17}
                      color="#FFFFFF"
                    />
                    <Text style={styles.primaryActionText}>
                      {claimed
                        ? 'Claim sent — waiting for review'
                        : item.type === 'found'
                          ? 'This might be mine'
                          : 'I found this'}
                    </Text>
                  </>
                )}
              </Pressable>

              <Pressable onPress={onClose} style={styles.secondaryAction}>
                <Text style={styles.secondaryActionText}>Close</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = {
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#F4F2E9',
  },
  metaChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#4B554E',
  },
  divider: {
    height: 1,
    backgroundColor: '#EFEDE4',
    marginVertical: 14,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: '#8A938C',
  },
  description: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 21,
    color: '#3F4943',
  },
  locationRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  locationIcon: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E7F0EA',
  },
  locationTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#14201B',
  },
  locationCoords: {
    marginTop: 1,
    fontSize: 11,
    color: '#8A938C',
  },
  primaryAction: {
    marginTop: 18,
    height: 50,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#14614A',
  },
  primaryActionText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  secondaryAction: {
    marginTop: 8,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
  },
}
