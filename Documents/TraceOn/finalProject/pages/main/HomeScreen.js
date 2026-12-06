import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  Pressable,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

import { useAuth } from "../../context/AuthProvider";
import { supabase } from "../../lib/supabase";
import ItemDetailModal from "../../components/ItemDetailModal";
import ScreenEntrance from "../../components/ScreenEntrance";

const FILTERS = ["All", "Lost", "Found", "Returned"];

function normalize(row) {
  return {
    id: row.id,
    title: row.title || "Reported item",
    description: row.description || "",
    type: (row.type || "lost").toLowerCase(),
    status: row.status || "open",
    lat: Number(row.lat),
    lon: Number(row.lon),
    created_at: row.created_at,
    occurred_at: row.occurred_at ?? null,
    reporter_id: row.reporter_id,
    reporter_name: row.reporter_name || null,
    category: row.categories?.label ?? null,
    photo_url: row.photo_url ?? null,
  };
}

function timeAgo(value) {
  if (!value) return "";
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "";
  const mins = Math.max(1, Math.round((Date.now() - then) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(value).toLocaleDateString();
}

const PAGE_SIZE = 12;

// Fetch one page of the community wall. Range queries keep the list light as
// the campus fills up.
async function queryReports(from) {
  const to = from + PAGE_SIZE - 1;
  const withCategory = await supabase
    .from("reports")
    .select("*, categories(label)")
    .neq("status", "closed")
    .order("created_at", { ascending: false })
    .range(from, to);

  const rows = withCategory.error
    ? (
        await supabase
          .from("reports")
          .select("*")
          .neq("status", "closed")
          .order("created_at", { ascending: false })
          .range(from, to)
      ).data
    : withCategory.data;

  return (rows || []).map(normalize);
}

export default function HomeScreen({ navigation, route }) {
  const { profile, session } = useAuth();
  const fullName =
    profile?.full_name || session?.user?.user_metadata?.full_name || "";
  const firstName = fullName.trim().split(" ")[0] || "there";
  const initial = firstName.charAt(0).toUpperCase() || "T";
  const avatarUrl =
    profile?.avatar_url || session?.user?.user_metadata?.avatar_url || "";

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [selected, setSelected] = useState(null);
  const [claiming, setClaiming] = useState(false);
  const [claimed, setClaimed] = useState(false);

  async function handleClaim() {
    if (!selected || claiming) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      Alert.alert("Sign in required", "Please sign in to claim an item.");
      return;
    }
    if (user.id === selected.reporter_id) {
      Alert.alert("This is your report", "You cannot claim your own report.");
      return;
    }

    setClaiming(true);
    const { error } = await supabase.from("claims").insert({
      report_id: selected.id,
      claimant_id: user.id,
      message: `Hi! I believe "${selected.title}" is mine.`,
    });
    setClaiming(false);

    if (error) {
      if (/duplicate|unique/i.test(error.message)) {
        setClaimed(true);
        return;
      }
      Alert.alert("Could not send claim", error.message);
      return;
    }
    setClaimed(true);
  }

  const load = useCallback(async () => {
    const rows = await queryReports(0);
    setReports(rows);
    setHasMore(rows.length === PAGE_SIZE);
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const rows = await queryReports(reports.length);
      setReports((current) => {
        const seen = new Set(current.map((row) => row.id));
        return [...current, ...rows.filter((row) => !seen.has(row.id))];
      });
      setHasMore(rows.length === PAGE_SIZE);
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore, reports.length]);

  useEffect(() => {
    let mounted = true;
    async function fetchData() {
      if (!mounted) return;
      setLoading(true);
      try {
        await load();
      } catch {
        // ignore
      } finally {
        if (mounted) setLoading(false);
      }
    }
    fetchData();
    return () => {
      mounted = false;
    };
  }, [load, session?.user?.id]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  // Tapping a notification (or a saved item) opens this screen with a report id.
  // Show that report right away, even if it sits past the first page.
  const focusReportId = route?.params?.reportId;
  useEffect(() => {
    if (!focusReportId) return;

    const found = reports.find((item) => item.id === focusReportId);
    if (found) {
      setClaimed(false);
      setSelected(found);
      navigation?.setParams?.(null);
      return;
    }

    let active = true;
    (async () => {
      const withCategory = await supabase
        .from("reports")
        .select("*, categories(label)")
        .eq("id", focusReportId)
        .single();

      const row = withCategory.error
        ? (await supabase.from("reports").select("*").eq("id", focusReportId).single())
            .data
        : withCategory.data;

      if (active && row) {
        setClaimed(false);
        setSelected(normalize(row));
      }
      if (active) navigation?.setParams?.(null);
    })();

    return () => {
      active = false;
    };
  }, [focusReportId, reports, navigation]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((r) => {
      const matchesFilter =
        filter === "All" ||
        (filter === "Returned" ? r.status === "returned" : r.type === filter.toLowerCase());
      const matchesQuery =
        !q ||
        r.title.toLowerCase().includes(q) ||
        (r.description || "").toLowerCase().includes(q) ||
        (r.category || "").toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [reports, filter, query]);

  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScreenEntrance duration={650} distance={22}>
      <ScrollView
        className="px-4"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 110 }}
        refreshControl={
          // RefreshControl doesn't support className - tintColor is a native prop
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#14614A" />
        }
      >
        {/* Header */}
        <View className="mt-4 flex-row items-center justify-between">
          <View>
            <Text className="text-xs font-medium text-muted-foreground">Good day,</Text>
            <Text className="text-2xl font-bold text-foreground">{firstName}</Text>
            <Text className="text-xs text-muted-foreground">
              {today} · CvSU Main Campus
            </Text>
          </View>
          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={() => navigation?.navigate("Profile")}
              accessibilityRole="button"
              accessibilityLabel="View profile"
              className="h-11 w-11 overflow-hidden rounded-full bg-primary"
            >
              {avatarUrl ? (
                <Image
                  source={{ uri: avatarUrl }}
                  className="h-full w-full"
                  resizeMode="cover"
                />
              ) : (
                <View className="h-full w-full items-center justify-center">
                  <Text className="text-base font-bold text-primary-foreground">
                    {initial}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>

        {/* Search */}
        <View className="mt-5 h-12 flex-row items-center rounded-2xl border border-border bg-card px-4 shadow-sm">
          <Ionicons name="search" size={18} color="#8A938C" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search items, categories…"
            // TextInput placeholderTextColor doesn't support className - using hex as exception
            placeholderTextColor="#8A938C"
            className="ml-3 flex-1 text-sm text-card-foreground"
          />
          {query ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8} accessibilityRole="button">
              <Ionicons name="close-circle" size={18} color="#8A938C" />
            </Pressable>
          ) : null}
        </View>

        {/* Community Wall */}
        <View className="mt-5">
          <View className="mb-1 flex-row items-end justify-between">
            <Text className="text-xl font-bold text-foreground">Community wall</Text>
            <Pressable onPress={() => navigation?.navigate("Map")} accessibilityRole="button">
              <Text className="text-sm font-bold text-primary">Explore ↗</Text>
            </Pressable>
          </View>
          <Text className="mb-4 text-xs text-muted-foreground">
            {reports.length} report{reports.length === 1 ? "" : "s"} loaded · updated live
          </Text>

          {/* Filter Chips */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">
            {FILTERS.map((option) => {
              const active = option === filter;
              return (
                <Pressable
                  key={option}
                  onPress={() => setFilter(option)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  className={`mr-2 rounded-full px-4 py-2 ${
                    active ? "bg-primary" : "border border-border bg-card"
                  }`}
                >
                  <Text
                    className={`text-sm font-semibold ${
                      active ? "text-primary-foreground" : "text-foreground"
                    }`}
                  >
                    {option}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {loading ? (
            <View className="items-center py-12">
              <ActivityIndicator color="#14614A" />
              <Text className="mt-2 text-xs text-muted-foreground">Loading reports…</Text>
            </View>
          ) : visible.length === 0 ? (
            <View className="items-center rounded-2xl border border-dashed border-border bg-card p-6 py-12">
              <View className="h-12 w-12 items-center justify-center rounded-full bg-muted">
                <Ionicons name="file-tray-outline" size={24} color="#8A938C" />
              </View>
              <Text className="mt-3 text-base font-semibold text-foreground">
                Nothing here yet
              </Text>
              <Text className="mt-1 text-center text-xs text-muted-foreground">
                {reports.length === 0
                  ? "Be the first to post a lost or found item on campus."
                  : "No reports match your search or filter."}
              </Text>
            </View>
          ) : (
            <View className="gap-3">
              {visible.map((item) => {
                const isReturned = item.status === "returned";
                const isLost = item.type === "lost";
                const badgeBg = isReturned ? "bg-muted" : isLost ? "bg-destructive/10" : "bg-primary/10";
                const badgeTextColor = isReturned ? "text-muted-foreground" : isLost ? "text-destructive" : "text-primary";
                const badgeText = isReturned ? "RETURNED" : isLost ? "LOST" : "FOUND";
                
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      setClaimed(false);
                      setSelected(item);
                    }}
                    accessibilityRole="button"
                    style={{ flexDirection: "row", alignItems: "stretch" }}
                    className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm active:opacity-95"
                  >
                    {/* Photo / placeholder on left — fades into the card */}
                    <View
                      style={{ width: 120, minHeight: 108, position: "relative" }}
                      className="overflow-hidden"
                    >
                      {item.photo_url ? (
                        <Image
                          source={{ uri: item.photo_url }}
                          style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            width: "100%",
                            height: "100%",
                          }}
                          resizeMode="cover"
                        />
                      ) : (
                        <View
                          style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                          }}
                          className="items-center justify-center bg-muted"
                        >
                          <Ionicons name="image-outline" size={28} color="#8A938C" />
                        </View>
                      )}
                      {/* Gradient overlay: fades from transparent (image side) to white (card side) */}
                      <LinearGradient
                        colors={["transparent", "rgba(255,255,255,0.85)"]}
                        start={{ x: 0, y: 0.5 }}
                        end={{ x: 1, y: 0.5 }}
                        style={{
                          position: "absolute",
                          top: 0,
                          bottom: 0,
                          right: 0,
                          width: 56,
                        }}
                        pointerEvents="none"
                      />
                    </View>

                    {/* Details on right */}
                    <View className="flex-1 p-4">
                      <View className="mb-2 flex-row items-center justify-between">
                        <View className={`flex-row items-center rounded-full px-2.5 py-1 ${badgeBg}`}>
                          <Text
                            className={`text-[10px] font-extrabold tracking-wide ${badgeTextColor}`}
                          >
                            {badgeText}
                          </Text>
                        </View>
                        <Text className="text-xs font-medium text-muted-foreground">
                          {timeAgo(item.created_at)}
                        </Text>
                      </View>

                      <Text numberOfLines={1} className="text-base font-bold text-card-foreground">
                        {item.title}
                      </Text>

                      {item.description ? (
                        <Text
                          numberOfLines={2}
                          className="mt-1 text-xs leading-4 text-muted-foreground"
                        >
                          {item.description}
                        </Text>
                      ) : null}

                      <View className="mt-3 flex-row items-center">
                        <Ionicons name="location-outline" size={13} color="#8A938C" />
                        <Text numberOfLines={1} className="ml-1 text-xs font-medium text-muted-foreground">
                          {item.category || "Campus map"}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {!loading && hasMore ? (
            <Pressable
              onPress={loadMore}
              disabled={loadingMore}
              accessibilityRole="button"
              accessibilityLabel="Load more reports"
              className={`mt-4 h-12 flex-row items-center justify-center rounded-2xl border border-border bg-card ${
                loadingMore ? "opacity-60" : "active:opacity-90"
              }`}
            >
              {loadingMore ? (
                <ActivityIndicator color="#14614A" />
              ) : (
                <Text className="text-sm font-semibold text-primary">
                  Load more reports
                </Text>
              )}
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
      </ScreenEntrance>

      <ItemDetailModal
        item={selected}
        visible={Boolean(selected)}
        onClose={() => {
          setSelected(null);
          setClaimed(false);
        }}
        onClaim={handleClaim}
        claiming={claiming}
        claimed={claimed}
      />
    </SafeAreaView>
  );
}