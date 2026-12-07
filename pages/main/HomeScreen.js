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
import AsyncStorage from "@react-native-async-storage/async-storage";

import { useAuth } from "../../context/AuthProvider";
import { supabase } from "../../lib/supabase";
import { attachReporterAvatars } from "../../lib/avatars";
import { notify } from "../../lib/notify";
import { shareReport } from "../../lib/shareReport";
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
const HIDDEN_KEY = "traceon:hidden-reports";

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
  const [claimingId, setClaimingId] = useState(null);
  const [claimed, setClaimed] = useState(false);
  const [savingItemId, setSavingItemId] = useState(null);
  const [savedItems, setSavedItems] = useState(new Set());
  const [hiddenIds, setHiddenIds] = useState([]);
  // report_id -> claim status ('pending' | 'approved' | 'completed')
  const [claimStatuses, setClaimStatuses] = useState({});

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(HIDDEN_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setHiddenIds(parsed.map(String));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const flatListRef = useRef(null);

  // Load the reports this user has bookmarked so the Save buttons start in the
  // right state after a refresh or sign-in.
  // Load the reports this user has bookmarked so the Save buttons start in the
  // right state after a refresh or sign-in.
  useEffect(() => {
    let active = true;
    const userId = user?.id;

    (async () => {
      await Promise.resolve();
      if (!active) return;

      if (!userId) {
        setSavedItems(new Set());
        setClaimStatuses({});
        return;
      }

      try {
        const [{ data: savedData }, { data: claimsData }] = await Promise.all([
          supabase
            .from("saved_reports")
            .select("report_id")
            .eq("user_id", userId),
          supabase
            .from("claims")
            .select("report_id, status")
            .eq("claimant_id", userId)
            .neq("status", "rejected"),
        ]);

        if (active) {
          setSavedItems(new Set((savedData || []).map((row) => row.report_id)));
          setClaimStatuses(
            Object.fromEntries(
              (claimsData || []).map((row) => [row.report_id, row.status || "pending"]),
            ),
          );
        }
      } catch {
        if (active) {
          setSavedItems(new Set());
          setClaimStatuses({});
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [user?.id]);

  const handleClaim = useCallback(async (report) => {
    const target = report?.id ? report : selected;
    if (!target || claiming) return;

    const { data: { user: currentUser } } = await supabase.auth.getUser();

    if (!currentUser) {
      Alert.alert("Sign in required", "Please sign in to claim an item.");
      return;
    }
    // Guard against missing reporter_id (should not happen with proper denormalization)
    if (!target.reporter_id) {
      console.warn("[handleClaim] target.reporter_id is undefined");
      Alert.alert("Cannot claim", "This report is missing ownership info. Please try again.");
      return;
    }
    if (currentUser.id === target.reporter_id) {
      Alert.alert("This is your report", "You cannot claim your own report.");
      return;
    }

    setClaiming(true);
    setClaimingId(target.id);
    const claimMessage =
      target.type === "lost"
        ? `Hi! I found "${target.title}".`
        : `Hi! I believe "${target.title}" is mine.`;
    const { error } = await supabase.from("claims").insert({
      report_id: target.id,
      claimant_id: currentUser.id,
      message: claimMessage,
    });
    setClaiming(false);
    setClaimingId(null);

    if (error) {
      if (/duplicate|unique/i.test(error.message)) {
        // Already claimed — keep it pending until the owner reviews it.
        setClaimStatuses((prev) => ({ ...prev, [target.id]: prev[target.id] || "pending" }));
        return;
      }
      Alert.alert("Could not send claim", error.message);
      return;
    }
    setClaimed(true);
    // Claims start pending; the poster must approve before it counts as claimed.
    setClaimStatuses((prev) => ({ ...prev, [target.id]: "pending" }));
  }, [claiming, selected]);

  const handleSave = useCallback(async (itemId, nextSaved) => {
    if (!user) {
      notify("Sign in required", "Please sign in to save items.");
      return false;
    }
    if (savingItemId === itemId) return false;

    const updateSavedState = (isSaved) => {
      setSavedItems((prev) => {
        const next = new Set(prev);
        if (isSaved) next.add(itemId); else next.delete(itemId);
        return next;
      });
    };

    // Optimistically reflect the tap, then roll back if the write fails.
    setSavingItemId(itemId);
    updateSavedState(nextSaved);
    try {
      const { error } = nextSaved
        ? await supabase.from("saved_reports").insert({ user_id: user.id, report_id: itemId })
        : await supabase
            .from("saved_reports")
            .delete()
            .eq("user_id", user.id)
            .eq("report_id", itemId);

      if (error) {
        // The row may already exist if another screen saved it first.
        if (nextSaved && /duplicate|unique/i.test(error.message)) return true;
        throw error;
      }
      return true;
    } catch (error) {
      updateSavedState(!nextSaved);
      notify("Could not update saved items", error?.message || "Please try again.");
      return false;
    } finally {
      setSavingItemId(null);
    }
  }, [user, savingItemId]);

  const handleShare = useCallback(async (item) => {
    try {
      const result = await shareReport(item);
      if (result === "copied") {
        notify("Link copied", "This browser cannot open a share sheet, so the report link was copied instead.");
      } else if (result === "unavailable") {
        notify("Sharing unavailable", "This device cannot share right now. Please try again.");
      }
    } catch (error) {
      if (error?.name !== "AbortError" && error?.message !== "User didn't complete the action") {
        notify("Could not share", error?.message || "Please try again.");
      }
    }
  }, []);

  const handleDeleteReport = useCallback(
    async (item) => {
      const currentUserId = user?.id;
      if (!currentUserId) {
        Alert.alert("Sign in required", "Please sign in to delete your post.");
        throw new Error("not signed in");
      }

      // `.select()` makes Supabase return the deleted rows. Without it a delete
      // silently "succeeds" even when RLS removed nothing, which made posts
      // vanish then reappear after a refresh.
      const { data, error } = await supabase
        .from("reports")
        .delete()
        .eq("id", item.id)
        .eq("reporter_id", currentUserId)
        .select("id");
      if (error) {
        Alert.alert("Could not delete post", error.message);
        throw error;
      }
      if (!data || data.length === 0) {
        Alert.alert(
          "Could not delete post",
          "Only the person who posted this can delete it. Refresh and try again.",
        );
        throw new Error("No rows were deleted");
      }

      // Best-effort cleanup of the uploaded photo so the bucket does not grow.
      const photoUrl = item.photo_url || item.photoUrl;
      const marker = "/report-photos/";
      if (typeof photoUrl === "string" && photoUrl.includes(marker)) {
        const path = photoUrl.split(marker)[1]?.split("?")[0];
        if (path) {
          try {
            await supabase.storage.from("report-photos").remove([path]);
          } catch {
            // The row is already gone; an orphaned file is not worth failing on.
          }
        }
      }

      setReports((current) => current.filter((row) => row.id !== item.id));
      setSelected((current) => (current?.id === item.id ? null : current));
      setClaimStatuses((current) => {
        if (!(item.id in current)) return current;
        const next = { ...current };
        delete next[item.id];
        return next;
      });
    },
    [user],
  );

  const handleHideReport = useCallback((item) => {
    setHiddenIds((current) => {
      const id = String(item.id);
      if (current.includes(id)) return current;
      const next = [...current, id];
      AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const handleEdit = useCallback((item) => {
    // Navigate to Report screen with edit mode
    navigation?.navigate("Report", { editItem: item });
  }, [navigation]);

  const handleReport = useCallback((item) => {
    Alert.alert(
      'Report this post',
      'This will notify moderators. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Report', style: 'destructive', onPress: () => {
          notify('Reported', 'Thank you. Our team will review this post.');
          // TODO: Insert into moderation table
        }}
      ]
    );
  }, []);

  const load = useCallback(async (options) => {
    const rows = await queryReports(0);
    setReports(await attachReporterAvatars(rows, options));
    setHasMore(rows.length === PAGE_SIZE);
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const rows = await queryReports(reports.length);
      const withAvatars = await attachReporterAvatars(rows);
      setReports((current) => {
        const seen = new Set(current.map((row) => row.id));
        return [...current, ...withAvatars.filter((row) => !seen.has(row.id))];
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
    await load({ force: true });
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
      if (hiddenIds.includes(String(r.id))) return false;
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
  }, [reports, filter, query, hiddenIds]);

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
        onShare={handleShare}
        onEdit={handleEdit}
        onReport={handleReport}
        claiming={claiming && claimingId === item.id}
        saving={savingItemId === item.id}
        saved={savedItems.has(item.id)}
        disabled={user?.id === item.reporter_id}
        onDelete={handleDeleteReport}
        onHide={handleHideReport}
        claimStatus={claimStatuses[item.id]}
      />
    </View>
  ), [feedHeight, claiming, claimingId, handleClaim, handleSave, handleShare, handleEdit, handleReport, handleDeleteReport, handleHideReport, user?.id, savingItemId, savedItems, claimStatuses]);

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
        claimStatus={selected ? claimStatuses[selected.id] : undefined}
      />
    </SafeAreaView>
  );
}