import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'

import CampusMap from '../components/CampusMap'
import ItemDetailModal from '../components/ItemDetailModal'
import { BUILDINGS, CAMPUS } from '../data/campusMap'
import { supabase } from '../lib/supabase'
import { fetchMyClaimStatus, sendClaim } from '../lib/claims'
import { useAuth } from '../context/AuthProvider'

const COLORS = {
  primary: '#14614A',
  text: '#14201B',
  muted: '#737A75',
  lost: '#B42318',
}

const FILTERS = ['All', 'Lost', 'Found']

function normalizeReport(row) {
  return {
    id: row.id,
    title: row.title || 'Reported item',
    description: row.description || '',
    place: row.place || '',
    type: (row.type || 'lost').toLowerCase(),
    lat: Number(row.lat),
    lon: Number(row.lon),
    created_at: row.created_at,
    occurred_at: row.occurred_at ?? null,
    status: row.status,
    reporter_id: row.reporter_id,
    reporter_name: row.reporter_name || null,
    category: row.category || null,
    photo_url: row.photo_url || null,
  }
}

export default function MapScreen({ navigation }) {
  const { session } = useAuth()
  const [filter, setFilter] = useState('All')
  const [selectedId, setSelectedId] = useState(null)
  const [showFullDetail, setShowFullDetail] = useState(false)
  const [pinCoords, setPinCoords] = useState(null)
  const [mapSize, setMapSize] = useState({ width: 0, height: 0 })
  const [cardSize, setCardSize] = useState({ width: 0, height: 0 })
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [claiming, setClaiming] = useState(false)
  // report_id -> 'pending' | 'approved'
  const [claimStatusMap, setClaimStatusMap] = useState(new Map())

  // Load active claim statuses for the current user so a pending claim reads as
  // Pending and only an approved one reads as Claimed.
  useEffect(() => {
    let active = true
    const userId = session?.user?.id

    ;(async () => {
      await Promise.resolve()
      if (!active) return

      if (!userId) {
        setClaimStatusMap(new Map())
        return
      }

      const map = await fetchMyClaimStatus(userId)
      if (active) setClaimStatusMap(map)
    })()

    return () => {
      active = false
    }
  }, [session?.user?.id])

  const loadReports = useCallback(async () => {
    setError('')
    // The map is for items still up for grabs: once a claim is approved or the
    // item is handed back, its pin goes away.
    const ACTIVE = ['open', 'matched']
    const { data, error: queryError } = await supabase
      .from('reports')
      .select('*, categories(label)')
      .in('status', ACTIVE)
      .order('created_at', { ascending: false })

    if (queryError) {
      // A missing optional column (e.g. photo_url) should not blank the map.
      const fallback = await supabase
        .from('reports')
        .select('*')
        .in('status', ACTIVE)
        .order('created_at', { ascending: false })

      if (fallback.error) {
        setError('Could not load reports right now.')
        setReports([])
        return
      }

      setReports((fallback.data || []).map(normalizeReport))
      return
    }

    setReports(
      (data || []).map((row) =>
        normalizeReport({ ...row, category: row.categories?.label ?? null }),
      ),
    )
  }, [])

  useEffect(() => {
    async function init() {
      setLoading(true)
      await loadReports().catch(() => {})
      setLoading(false)
    }
    init()
  }, [loadReports, session?.user?.id])

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    try {
      await loadReports()
      const userId = session?.user?.id
      if (userId) {
        const map = await fetchMyClaimStatus(userId)
        setClaimStatusMap(map)
      }
    } finally {
      setRefreshing(false)
    }
  }, [loadReports, session?.user?.id])

  const pins = reports.filter(
    (item) => filter === 'All' || item.type === filter.toLowerCase(),
  )

  const selected = reports.find((item) => item.id === selectedId) || null

  async function handleClaim() {
    if (!selected || claiming) return

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      Alert.alert('Sign in required', 'Please sign in to claim an item.')
      return
    }
    if (user.id === selected.reporter_id) {
      Alert.alert('This is your report', 'You cannot claim your own report.')
      return
    }

    setClaiming(true)
    const message =
      selected.type === 'lost'
        ? `Hi! I found "${selected.title}".`
        : `Hi! I believe "${selected.title}" is mine.`

    try {
      const result = await sendClaim({
        reportId: selected.id,
        userId: user.id,
        message,
      })
      setClaimStatusMap((prev) => {
        const next = new Map(prev)
        next.set(selected.id, result.status || 'pending')
        return next
      })
    } catch (claimError) {
      Alert.alert('Could not send claim', claimError.message)
    } finally {
      setClaiming(false)
    }
  }

  const handleSelect = useCallback(
    (id, coords) => {
      if (!id) {
        setSelectedId(null)
        setShowFullDetail(false)
        setPinCoords(null)
        return
      }
      if (coords) {
        setPinCoords(coords)
      }
      if (id === selectedId && !showFullDetail) {
        setShowFullDetail(true)
      } else {
        setSelectedId(id)
        setShowFullDetail(false)
      }
    },
    [selectedId, showFullDetail],
  )

  // Position the preview card just above the tapped pin, kept fully inside the
  // map. If there is no room above the pin, show it below instead.
  const previewPos =
    selected && pinCoords
      ? (() => {
          const mapW = mapSize.width || 0
          const mapH = mapSize.height || 0
          const w = cardSize.width || 300
          const h = cardSize.height || 280
          const pad = 8
          const gap = 18

          let left = pinCoords.x - w / 2
          left = Math.max(pad, Math.min(left, mapW - w - pad))

          let top = pinCoords.y - h - gap
          let tail = 'bottom'
          if (top < pad) {
            top = pinCoords.y + gap
            tail = 'top'
          }
          top = Math.max(pad, Math.min(top, mapH - h - pad))

          const tailLeft = Math.max(16, Math.min(pinCoords.x - left - 12, w - 40))
          return { left, top, tail, tailLeft }
        })()
      : null

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView
        className="px-5 pt-3"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        <View className="pb-[110px]">
          <View className="flex-row items-center gap-3">
            <View className="flex-1">
              <Text className="text-[10px] font-bold tracking-[1.4px] text-primary">
                INTERACTIVE 2D MAP
              </Text>
              <Text className="mt-0.5 text-[25px] font-bold tracking-tight text-foreground">
                CvSU Main Campus
              </Text>
            </View>

            <Pressable
              onPress={() => navigation?.navigate('Report')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Report an item"
              className="h-[46px] w-[46px] items-center justify-center rounded-full bg-primary shadow-lg"
            >
              <Ionicons name="add" size={26} color="#FFFFFF" />
            </Pressable>
          </View>

          <View className="mt-[18px] flex-row items-center justify-between gap-2">
            <View className="flex-shrink flex-row gap-2">
              {FILTERS.map((option) => {
                const active = option === filter
                return (
                  <Pressable
                    key={option}
                    onPress={() => {
                      setFilter(option)
                      setSelectedId(null)
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    className={`h-9 items-center justify-center rounded-full border px-4 ${
                      active
                        ? 'border-foreground bg-foreground'
                        : 'border-border bg-card'
                    }`}
                  >
                    <Text
                      className={`text-[13px] ${
                        active
                          ? 'font-semibold text-primary-foreground'
                          : 'font-medium text-foreground'
                      }`}
                    >
                      {option}
                    </Text>
                  </Pressable>
                )
              })}
            </View>

            <View className="h-[30px] items-center justify-center rounded-full bg-secondary px-3">
              <Text className="text-[10px] font-bold tracking-wide text-primary">
                {pins.length} PINS
              </Text>
            </View>
          </View>

          <View
            className="relative mt-3.5 h-[600px] rounded-[26px] border border-border bg-muted"
            onLayout={(e) =>
              setMapSize({
                width: e.nativeEvent.layout.width,
                height: e.nativeEvent.layout.height,
              })
            }
          >
            <CampusMap
              campus={CAMPUS}
              buildings={BUILDINGS}
              items={pins}
              filter={filter}
              selectedId={selectedId}
              onSelect={handleSelect}
            />

            <View
              pointerEvents="none"
              className="absolute left-3 right-[62px] top-3 h-9 flex-row items-center gap-1.5 rounded-full border border-border bg-card/95 px-3 shadow-md"
            >
              <Ionicons
                name="location-outline"
                size={14}
                color={COLORS.primary}
              />
              <Text
                className="flex-1 text-[12px] font-medium text-foreground"
                numberOfLines={1}
              >
                Tap a pin to see the report.
              </Text>
            </View>

            <View
              pointerEvents="none"
              className="absolute bottom-3 left-3 h-[38px] flex-row items-center gap-1.5 rounded-full border border-border bg-card/95 px-3.5 shadow-md"
            >
              <View className="ml-1 h-[9px] w-[9px] rounded-full bg-destructive" />
              <Text className="text-[11px] font-medium text-muted-foreground">
                Lost
              </Text>
              <View className="ml-1 h-[9px] w-[9px] rounded-full bg-primary" />
              <Text className="text-[11px] font-medium text-muted-foreground">
                Found
              </Text>
            </View>

            <View
              pointerEvents="box-none"
              className="absolute inset-0 z-[900]"
            >
              {selected && !showFullDetail && pinCoords && previewPos ? (
                <View
                  className="w-full max-w-[320px] overflow-hidden rounded-[18px] border border-border bg-card shadow-xl"
                  style={{
                    position: 'absolute',
                    top: previewPos.top,
                    left: previewPos.left,
                  }}
                  onLayout={(e) =>
                    setCardSize({
                      width: e.nativeEvent.layout.width,
                      height: e.nativeEvent.layout.height,
                    })
                  }
                >
                  <View className="relative h-[120px] w-full items-center justify-center bg-background">
                    {selected.photo_url ? (
                      <Image
                        source={{ uri: selected.photo_url }}
                        className="h-full w-full"
                        resizeMode="cover"
                      />
                    ) : (
                      <View className="h-full w-full items-center justify-center bg-secondary">
                        <Ionicons
                          name="cube-outline"
                          size={32}
                          color={COLORS.primary}
                        />
                      </View>
                    )}

                    <View
                      className={`absolute left-2.5 top-2.5 rounded-full px-2 py-[3px] ${
                        selected.type === 'found'
                          ? 'bg-primary'
                          : 'bg-destructive'
                      }`}
                    >
                      <Text className="text-[10px] font-bold tracking-wide text-primary-foreground">
                        {selected.type.toUpperCase()}
                      </Text>
                    </View>

                    <Pressable
                      onPress={() => setSelectedId(null)}
                      className="absolute right-2.5 top-2.5 h-[26px] w-[26px] items-center justify-center rounded-full bg-foreground/50"
                      hitSlop={8}
                    >
                      <Ionicons name="close" size={16} color="#FFFFFF" />
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={() => setShowFullDetail(true)}
                    className="p-3"
                  >
                    <Text
                      className="text-base font-bold text-foreground"
                      numberOfLines={1}
                    >
                      {selected.title}
                    </Text>

                    {selected.reporter_name ? (
                      <View className="mt-1 flex-row items-center gap-1">
                        <Ionicons
                          name="person-circle-outline"
                          size={13}
                          color={COLORS.muted}
                        />
                        <Text
                          className="flex-1 text-[11px] font-medium text-muted-foreground"
                          numberOfLines={1}
                        >
                          Posted by {selected.reporter_name}
                        </Text>
                      </View>
                    ) : null}

                    <View className="mb-1.5 mt-1 flex-row flex-wrap gap-1.5">
                      {selected.place ? (
                        <View className="flex-row items-center gap-1 rounded-full bg-secondary px-2 py-[3px]">
                          <Ionicons
                            name="location-outline"
                            size={11}
                            color={COLORS.primary}
                          />
                          <Text
                            className="text-[11px] font-semibold text-primary"
                            numberOfLines={1}
                          >
                            {selected.place}
                          </Text>
                        </View>
                      ) : null}
                      {selected.category ? (
                        <View className="flex-row items-center gap-1 rounded-full bg-secondary px-2 py-[3px]">
                          <Text
                            className="text-[11px] font-semibold text-primary"
                            numberOfLines={1}
                          >
                            {selected.category}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {selected.description ? (
                      <Text
                        className="mb-2.5 text-[12px] leading-4 text-muted-foreground"
                        numberOfLines={2}
                      >
                        {selected.description}
                      </Text>
                    ) : null}

                    <Pressable
                      onPress={() => setShowFullDetail(true)}
                      className="h-9 flex-row items-center justify-center gap-1.5 rounded-[10px] bg-primary"
                    >
                      <Ionicons
                        name="eye-outline"
                        size={15}
                        color="#FFFFFF"
                      />
                      <Text className="text-[12px] font-bold text-primary-foreground">
                        See complete details
                      </Text>
                    </Pressable>
                  </Pressable>
                </View>
              ) : null}

              {selected && !showFullDetail && previewPos && cardSize.height ? (
                <View
                  pointerEvents="none"
                  className={`absolute h-0 w-0 border-l-[12px] border-r-[12px] border-l-transparent border-r-transparent ${
                    previewPos.tail === 'top'
                      ? 'border-b-[12px] border-b-card'
                      : 'border-t-[12px] border-t-card'
                  }`}
                  style={{
                    top:
                      previewPos.tail === 'top'
                        ? previewPos.top - 11
                        : previewPos.top + cardSize.height - 1,
                    left: previewPos.left + previewPos.tailLeft,
                  }}
                />
              ) : null}
            </View>

            {loading ? (
              <View
                pointerEvents="none"
                className="absolute bottom-[58px] left-3 right-3 flex-row items-center gap-2 rounded-[14px] border border-border bg-card/95 px-3.5 py-2.5"
              >
                <ActivityIndicator color={COLORS.primary} />
                <Text className="flex-1 text-[12px] font-medium text-muted-foreground">
                  Loading reports…
                </Text>
              </View>
            ) : pins.length === 0 ? (
              <View
                pointerEvents="none"
                className="absolute bottom-[58px] left-3 right-3 flex-row items-center gap-2 rounded-[14px] border border-border bg-card/95 px-3.5 py-2.5"
              >
                <Ionicons
                  name="pin-outline"
                  size={22}
                  color={COLORS.muted}
                />
                <Text className="flex-1 text-[12px] font-medium text-muted-foreground">
                  No {filter === 'All' ? '' : filter.toLowerCase()} reports on
                  the map yet.
                </Text>
              </View>
            ) : null}
          </View>

          <View className="mt-3.5 flex-row items-center justify-between gap-2.5">
            <Text className="flex-1 text-[11px] text-muted-foreground">
              {error
                ? error
                : 'Pins show reported locations, not live GPS. Pull down to refresh.'}
            </Text>
            <Pressable
              onPress={() => navigation?.navigate('Report')}
              className="h-[34px] flex-row items-center gap-1.5 rounded-full bg-secondary px-3"
            >
              <Ionicons
                name="add-circle-outline"
                size={16}
                color={COLORS.primary}
              />
              <Text className="text-[12px] font-bold text-primary">
                Add a report
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      <ItemDetailModal
        item={selected}
        visible={Boolean(selected) && showFullDetail}
        onClose={() => {
          setSelectedId(null)
          setShowFullDetail(false)
        }}
        onClaim={handleClaim}
        claiming={claiming}
        claimStatus={selected ? claimStatusMap.get(selected.id) || null : null}
      />
    </SafeAreaView>
  )
}
