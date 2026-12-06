import React, { useCallback, useEffect, useMemo, useState, useRef } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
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

import { useAuth } from "../../context/AuthProvider";
import { supabase } from "../../lib/supabase";
import ItemDetailModal from "../../components/ItemDetailModal";
import PostCard from "../../components/PostCard";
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
    user_id: row.reporter_id,
    user_name: row.reporter_name || null,
    user_avatar: row.reporter_avatar || null,
    category: row.categories?.label ?? null,
    photo_url: row.photo_url ?? null,
    location_name: row.location_name || null,
  };
}

const PAGE_SIZE = 12;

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
  const { profile, session, user } = useAuth();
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
  const [savingItemId, setSavingItemId] = useState(null);

  const flatListRef = useRef(null);

  async function handleClaim() {
    if (!selected || claiming) return;

    const { data: { user: currentUser } } = await supabase.auth.getUser();

    if (!currentUser) {
      Alert.alert("Sign in required", "Please sign in to claim an item.");
      return;
    }
    if (currentUser.id === selected.reporter_id) {
      Alert.alert("This is your report", "You cannot claim your own report.");
      return;
    }

    setClaiming(true);
    const { error } = await supabase.from("claims").insert({
      report_id: selected.id,
      claimant_id: currentUser.id,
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

  const handleSave = useCallback(async (itemId, nextSaved) => {
    if (!user) {
      Alert.alert("Sign in required", "Please sign in to save items.");
      return false;
    }
    setSavingItemId(itemId);
    try {
      if (nextSaved) {
        await supabase.from("saved_items").insert({ user_id: user.id, report_id: itemId });
      } else {
        await supabase.from("saved_items").delete().eq("user_id", user.id).eq("report_id", itemId);
      }
      return true;
    } catch {
      return false;
    } finally {
      setSavingItemId(null);
    }
  }, [user]);

  const handleShare = useCallback(() => {
    // Share functionality can be added with expo-sharing
    console.log("Share pressed");
  }, []);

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
        ? (await supabase.from("reports").select("*").eq("id", focusReportId).single()).data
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

  const renderItem = useCallback(({ item }) => (
    <PostCard
      key={item.id}
      item={item}
      onPressImage={() => {
        setClaimed(false);
        setSelected(item);
      }}
      onClaim={handleClaim}
      onSave={(next) => handleSave(item.id, next)}
      onShare={handleShare}
      claiming={claiming && selected?.id === item.id}
      saving={savingItemId === item.id}
      saved={false} // Could be enhanced with saved_items query
      disabled={user?.id === item.reporter_id}
    />
  ), [claiming, selected, handleClaim, handleSave, handleShare, user?.id]);

  const ItemSeparatorComponent = useCallback(() => (
    <View style={{ height: 16 }} />
  ), []);

  const ListEmptyComponent = useCallback(() => (
    <View className="items-center rounded-2xl border border-dashed border-border bg-card p-6 py-12 mx-4 mt-4">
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
  ), [reports.length]);

  const ListFooterComponent = useCallback(() => {
    if (loadingMore) {
      return (
        <View className="py-4 items-center">
          <ActivityIndicator color="#14614A" />
        </View>
      );
    }
    if (hasMore && !loading) {
      return (
        <Pressable
          onPress={loadMore}
          accessibilityRole="button"
          accessibilityLabel="Load more reports"
          className="mx-4 mt-2 h-12 flex-row items-center justify-center rounded-2xl border border-border bg-card active:opacity-90"
        >
          <Text className="text-sm font-semibold text-primary">Load more reports</Text>
        </Pressable>
      );
    }
    return null;
  }, [loadingMore, hasMore, loading, loadMore]);

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScreenEntrance duration={650} distance={22}>
        <FlatList
          ref={flatListRef}
          data={visible}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          ItemSeparatorComponent={ItemSeparatorComponent}
          ListEmptyComponent={visible.length === 0 && !loading ? ListEmptyComponent : null}
          ListFooterComponent={ListFooterComponent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#14614A" />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 0,
            paddingBottom: 120,
          }}
          initialNumToRender={6}
          maxToRenderPerBatch={6}
          windowSize={10}
          removeClippedSubviews={true}
          ListHeaderComponent={() => (
            <View className="pt-4">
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
                  placeholderTextColor="#8A938C"
                  className="ml-3 flex-1 text-sm text-card-foreground"
                />
                {query ? (
                  <Pressable onPress={() => setQuery("")} hitSlop={8} accessibilityRole="button">
                    <Ionicons name="close-circle" size={18} color="#8A938C" />
                  </Pressable>
                ) : null}
              </View>

              {/* Community Wall Title + Filter Chips */}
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
              </View>
            </View>
          )}
        />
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