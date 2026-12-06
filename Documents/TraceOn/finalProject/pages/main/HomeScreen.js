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
  Share,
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
  const [savedItems, setSavedItems] = useState(new Set());

  const flatListRef = useRef(null);

  // Fetch saved items for current user
  const loadSavedItems = useCallback(async () => {
    if (!user) {
      setSavedItems(new Set());
      return;
    }
    try {
      const { data } = await supabase
        .from("saved_items")
        .select("report_id")
        .eq("user_id", user.id);
      setSavedItems(new Set((data || []).map(d => d.report_id)));
    } catch {
      setSavedItems(new Set());
    }
  }, [user]);

  useEffect(() => {
    loadSavedItems();
  }, [loadSavedItems, user?.id]);

  const handleClaim = useCallback(async (report) => {
    const target = report?.id ? report : selected;
    if (!target || claiming) return;
    setSelected(target);

    const { data: { user: currentUser } } = await supabase.auth.getUser();

    if (!currentUser) {
      Alert.alert("Sign in required", "Please sign in to claim an item.");
      return;
    }
    if (currentUser.id === target.reporter_id) {
      Alert.alert("This is your report", "You cannot claim your own report.");
      return;
    }

    setClaiming(true);
    const { error } = await supabase.from("claims").insert({
      report_id: target.id,
      claimant_id: currentUser.id,
      message: `Hi! I believe "${target.title}" is mine.`,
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
  }, [claiming, selected]);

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
      // Optimistic update
      setSavedItems(prev => {
        const next = new Set(prev);
        if (nextSaved) next.add(itemId); else next.delete(itemId);
        return next;
      });
      return true;
    } catch {
      return false;
    } finally {
      setSavingItemId(null);
    }
  }, [user]);

  const handleShare = useCallback(async (item) => {
    try {
      const shareUrl = `${window.location?.origin || 'https://traceon.app'}/report/${item.id}`;
      const message = `${item.type === 'found' ? 'Found' : 'Lost'}: ${item.title}\n${item.description || ''}\n\nView on TraceOn: ${shareUrl}`;
      
      const result = await Share.share({
        message,
        url: shareUrl,
        title: item.title,
      });
    } catch (e) {
      if (e?.message !== "User didn't complete the action") {
        console.warn('Share failed:', e);
      }
    }
  }, []);

  const handleEdit = useCallback((item) => {
    // Navigate to Report screen with edit mode
    navigation?.navigate("Report", { editItem: item });
  }, [navigation]);

  const handleDelete = useCallback(async (item) => {
    setClaimed(false);
    setSelected(null);
    try {
      // Delete associated photo if exists
      if (item.photo_url) {
        const path = item.photo_url.split('/report-photos/')[1];
        if (path) {
          await supabase.storage.from('report-photos').remove([path]);
        }
      }
      // Delete the report
      const { error } = await supabase.from("reports").delete().eq("id", item.id);
      if (error) throw error;
      
      // Remove from local state
      setReports(prev => prev.filter(r => r.id !== item.id));
      Alert.alert("Deleted", "Your post has been removed.");
    } catch (e) {
      Alert.alert("Could not delete", e?.message || "Please try again");
    }
  }, []);

  const handleMarkReturned = useCallback(async (item) => {
    setClaimed(false);
    setSelected(null);
    try {
      // Update report status to returned
      const { error } = await supabase
        .from("reports")
        .update({ status: "returned" })
        .eq("id", item.id);
      if (error) throw error;

      // Close any pending claims
      await supabase
        .from("claims")
        .update({ status: "returned", resolved_at: new Date().toISOString() })
        .eq("report_id", item.id)
        .in("status", ["pending", "matched", "claimed"]);

      // Update local state
      setReports(prev => prev.map(r => 
        r.id === item.id ? { ...r, status: "returned", type: "returned" } : r
      ));
      Alert.alert("Marked as returned", "The item has been returned to its owner.");
    } catch (e) {
      Alert.alert("Could not update", e?.message || "Please try again");
    }
  }, []);

  const handlePressProfile = useCallback((item) => {
    // For now, show an alert - in future, navigate to other-user profile
    Alert.alert(
      item.user_name || "Anonymous",
      "Viewing other user profiles is coming soon.",
      [{ text: "OK" }]
    );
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

  useEffect(() => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filter, query]);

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

  const [feedHeight, setFeedHeight] = useState(0);

  const renderItem = useCallback(({ item }) => (
    <View style={{ height: feedHeight }}>
      <PostCard
        item={item}
        onPressImage={() => {
          setClaimed(false);
          setSelected(item);
        }}
        onClaim={() => handleClaim(item)}
        onSave={(next) => handleSave(item.id, next)}
        onShare={(item) => handleShare(item)}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onMarkReturned={handleMarkReturned}
        onPressProfile={handlePressProfile}
        claiming={claiming && selected?.id === item.id}
        saving={savingItemId === item.id}
        saved={savedItems.has(item.id)}
        disabled={user?.id === item.reporter_id}
      />
    </View>
  ), [feedHeight, claiming, selected, handleClaim, handleSave, handleShare, handleEdit, handleDelete, handleMarkReturned, handlePressProfile, user?.id, savingItemId, savedItems]);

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

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenEntrance duration={650} distance={22} style={{ flex: 1 }}>
        <View style={{ flex: 1 }}>
          <View className="bg-background px-4 pb-2 pt-3">
            <View className="flex-row items-center justify-between">
              <View className="min-w-0 flex-1 pr-3">
                <Text className="text-lg font-bold text-foreground">Community wall</Text>
                <Text className="text-[11px] text-muted-foreground" numberOfLines={1}>
                  Good day, {firstName} · {today}
                </Text>
              </View>
              <Pressable
                onPress={() => navigation?.navigate("Profile")}
                accessibilityRole="button"
                accessibilityLabel="View profile"
                className="h-11 w-11 overflow-hidden rounded-full bg-primary"
              >
                {avatarUrl ? (
                  <Image source={{ uri: avatarUrl }} className="h-full w-full" resizeMode="cover" />
                ) : (
                  <View className="h-full w-full items-center justify-center">
                    <Text className="text-base font-bold text-primary-foreground">{initial}</Text>
                  </View>
                )}
              </Pressable>
            </View>

            <View className="mt-2 h-11 flex-row items-center rounded-2xl border border-border bg-card px-4">
              <Ionicons name="search" size={18} color="#8A938C" />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search items, categories…"
                placeholderTextColor="#8A938C"
                accessibilityLabel="Search reports"
                className="ml-3 flex-1 text-sm text-card-foreground"
              />
              {query ? (
                <Pressable
                  onPress={() => setQuery("")}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                >
                  <Ionicons name="close-circle" size={18} color="#8A938C" />
                </Pressable>
              ) : null}
            </View>

            <View className="mt-2 flex-row items-center">
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-1">
                {FILTERS.map((option) => {
                  const active = option === filter;
                  return (
                    <Pressable
                      key={option}
                      onPress={() => setFilter(option)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      className={`mr-2 min-h-11 justify-center rounded-full px-4 ${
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
              <Pressable
                onPress={() => navigation?.navigate("Map")}
                accessibilityRole="button"
                accessibilityLabel="Explore the campus map"
                className="min-h-11 justify-center pl-2"
              >
                <Text className="text-sm font-bold text-primary">Explore</Text>
              </Pressable>
            </View>
          </View>

          <View
            style={{ flex: 1 }}
            onLayout={(event) => {
              const next = Math.round(event.nativeEvent.layout.height);
              setFeedHeight((current) => (current === next ? current : next));
            }}
          >
            {loading && reports.length === 0 ? (
              <View
                className="flex-1 items-center justify-center"
                accessibilityRole="progressbar"
                accessibilityLabel="Loading reports"
              >
                <ActivityIndicator color="#14614A" />
              </View>
            ) : visible.length === 0 ? (
              <ListEmptyComponent />
            ) : feedHeight > 0 ? (
              <FlatList
                ref={flatListRef}
                data={visible}
                renderItem={renderItem}
                keyExtractor={(item) => String(item.id)}
                snapToInterval={feedHeight}
                snapToAlignment="start"
                decelerationRate="fast"
                disableIntervalMomentum
                getItemLayout={(_, index) => ({
                  length: feedHeight,
                  offset: feedHeight * index,
                  index,
                })}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#14614A" />
                }
                onEndReached={loadMore}
                onEndReachedThreshold={0.4}
                showsVerticalScrollIndicator={false}
                initialNumToRender={2}
                maxToRenderPerBatch={2}
                windowSize={3}
                removeClippedSubviews={false}
              />
            ) : null}
            {loadingMore ? (
              <View className="absolute bottom-3 left-0 right-0 items-center" pointerEvents="none">
                <ActivityIndicator color="#14614A" />
              </View>
            ) : null}
          </View>
        </View>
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