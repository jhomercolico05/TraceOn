import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'

import CampusMap from '../components/CampusMap'
import ItemDetailModal from '../components/ItemDetailModal'
import { BUILDINGS, CAMPUS } from '../data/campusMap'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthProvider'

const COLORS = {
  bg: '#F7F3EA',
  surface: '#FFFFFF',
  border: '#E0DED2',
  text: '#14201B',
  muted: '#737A75',
  primary: '#14614A',
  primaryDark: '#0E4A38',
  lost: '#B42318',
  pill: '#E7F0EA',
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
    status: row.status,
    reporter_id: row.reporter_id,
    category: row.category || null,
    photo_url: row.photo_url || null,
  }
}

export default function MapScreen({ navigation }) {
  const { session } = useAuth()
  const [filter, setFilter] = useState('All')
  const [selectedId, setSelectedId] = useState(null)
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [claiming, setClaiming] = useState(false)
  const [claimed, setClaimed] = useState(false)

  const loadReports = useCallback(async () => {
    setError('')
    const { data, error: queryError } = await supabase
      .from('reports')
      .select('*, categories(label)')
      .neq('status', 'closed')
      .order('created_at', { ascending: false })

    if (queryError) {
      // A missing optional column (e.g. photo_url) should not blank the map.
      const fallback = await supabase
        .from('reports')
        .select('*')
        .neq('status', 'closed')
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
    setLoading(true)
    loadReports()
      .catch(() => {})
      .then(() => setLoading(false))
  }, [loadReports, session?.user?.id])

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    await loadReports()
    setRefreshing(false)
  }, [loadReports])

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
    const { error: claimError } = await supabase.from('claims').insert({
      report_id: selected.id,
      claimant_id: user.id,
      message: `Hi! I believe "${selected.title}" is mine.`,
    })
    setClaiming(false)

    if (claimError) {
      if (/duplicate|unique/i.test(claimError.message)) {
        setClaimed(true)
        return
      }
      Alert.alert('Could not send claim', claimError.message)
      return
    }
    setClaimed(true)
  }

  const handleSelect = useCallback(
    (id) => {
      if (!id) {
        setSelectedId(null)
        return
      }
      setClaimed(false)
      setSelectedId(id)
    },
    [],
  )

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => navigation?.goBack()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={styles.backButton}
          >
            <Ionicons name="chevron-back" size={20} color={COLORS.text} />
          </Pressable>

          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>INTERACTIVE 2D MAP</Text>
            <Text style={styles.title}>CvSU Main Campus</Text>
          </View>

          <Pressable
            onPress={() => navigation?.navigate('Report')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Report an item"
            style={styles.addButton}
          >
            <Ionicons name="add" size={26} color="#FFFFFF" />
          </Pressable>
        </View>

        <View style={styles.filterRow}>
          <View style={styles.chips}>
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
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {option}
                  </Text>
                </Pressable>
              )
            })}
          </View>

          <View style={styles.countPill}>
            <Text style={styles.countText}>{pins.length} PINS</Text>
          </View>
        </View>

        <View style={styles.mapCard}>
          <CampusMap
            campus={CAMPUS}
            buildings={BUILDINGS}
            items={pins}
            filter={filter}
            selectedId={selectedId}
            onSelect={handleSelect}
          />

          <View pointerEvents="none" style={styles.hintPill}>
            <Ionicons name="location-outline" size={14} color={COLORS.primary} />
            <Text style={styles.hintText} numberOfLines={1}>
              Tap a pin to see the report.
            </Text>
          </View>

          <View pointerEvents="none" style={styles.legend}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.lost }]} />
            <Text style={styles.legendText}>Lost</Text>
            <View style={[styles.legendDot, { backgroundColor: COLORS.primary }]} />
            <Text style={styles.legendText}>Found</Text>
          </View>

          {loading ? (
            <View pointerEvents="none" style={styles.mapOverlay}>
              <ActivityIndicator color={COLORS.primary} />
              <Text style={styles.mapOverlayText}>Loading reports…</Text>
            </View>
          ) : pins.length === 0 ? (
            <View pointerEvents="none" style={styles.mapOverlay}>
              <Ionicons name="pin-outline" size={22} color={COLORS.muted} />
              <Text style={styles.mapOverlayText}>
                No {filter === 'All' ? '' : filter.toLowerCase()} reports on the map yet.
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.footer}>
          <Text style={styles.note}>
            {error
              ? error
              : 'Pins show reported locations, not live GPS. Pull down to refresh.'}
          </Text>
          <Pressable
            onPress={() => navigation?.navigate('Report')}
            style={styles.footerButton}
          >
            <Ionicons name="add-circle-outline" size={16} color={COLORS.primary} />
            <Text style={styles.footerButtonText}>Add a report</Text>
          </Pressable>
        </View>
      </ScrollView>

      <ItemDetailModal
        item={selected}
        visible={Boolean(selected)}
        onClose={() => {
          setSelectedId(null)
          setClaimed(false)
        }}
        onClaim={handleClaim}
        claiming={claiming}
        claimed={claimed}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 110,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  eyebrow: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  title: {
    marginTop: 3,
    color: COLORS.text,
    fontSize: 25,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  addButton: {
    width: 46,
    height: 46,
    borderRadius: 999,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#14201B',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  filterRow: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  chips: {
    flexDirection: 'row',
    gap: 8,
    flexShrink: 1,
  },
  chip: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: COLORS.primaryDark,
    borderColor: COLORS.primaryDark,
  },
  chipText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '500',
  },
  chipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  countPill: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: COLORS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  mapCard: {
    height: 430,
    marginTop: 14,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#EFEDE2',
    overflow: 'hidden',
  },
  hintPill: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 62,
    height: 36,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: '#E6E4D9',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    shadowColor: '#14201B',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  hintText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '500',
  },
  legend: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    height: 38,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: '#E6E4D9',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    shadowColor: '#14201B',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 999,
    marginLeft: 4,
  },
  legendText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '500',
  },
  mapOverlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 58,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: '#E6E4D9',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mapOverlayText: {
    flex: 1,
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '500',
  },
  footer: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  note: {
    flex: 1,
    color: COLORS.muted,
    fontSize: 11,
  },
  footerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 999,
    backgroundColor: COLORS.pill,
  },
  footerButtonText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '700',
  },
})
