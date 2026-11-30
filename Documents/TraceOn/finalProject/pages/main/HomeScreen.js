import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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

const FILTERS = ["All", "Lost", "Found", "Returned"];

function normalize(row) {
  const cat = row.category || row.categories?.label || null;
  return {
    id: row.id,
    title: row.title || "Reported item",
    description: row.description || "",
    type: (row.type || "lost").toLowerCase(),
    status: row.status || "open",
    lat: Number(row.lat),
    lon: Number(row.lon),
    created_at: row.created_at,
    reporter_id: row.reporter_id,
    category: cat,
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

export default function HomeScreen({ navigation }) {
  const { profile, session } = useAuth();
  const fullName =
    profile?.full_name || session?.user?.user_metadata?.full_name || "";
  const firstName = fullName.trim().split(" ")[0] || "there";
  const initial = firstName.charAt(0).toUpperCase() || "T";

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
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
    let { data, error } = await supabase
      .from("reports")
      .select("*, categories(label)")
      .neq("status", "closed")
      .order("created_at", { ascending: false })
      .limit(60);

    if (error || !data) {
      const fallback = await supabase
        .from("reports")
        .select("*")
        .neq("status", "closed")
        .order("created_at", { ascending: false })
        .limit(60);
      data = fallback.data || [];
    }

    setReports(
      (data || []).map((row) => normalize(row)),
    );
  }, []);

  useEffect(() => {
    setLoading(true);
    load()
      .catch(() => {})
      .then(() => setLoading(false));
  }, [load, session?.user?.id]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const stats = useMemo(() => {
    const lost = reports.filter((r) => r.type === "lost" && r.status !== "returned");
    const found = reports.filter((r) => r.type === "found" && r.status !== "returned");
    const returned = reports.filter((r) => r.status === "returned");
    return [
      { label: "Lost", value: lost.length, icon: "alert-circle-outline", type: "lost" },
      { label: "Found", value: found.length, icon: "checkmark-circle-outline", type: "found" },
      { label: "Returned", value: returned.length, icon: "heart-outline", type: "returned" },
    ];
  }, [reports]);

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
      <ScrollView
        className="px-4"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 110 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#14614A" />
        }
      >
        {/* Header */}
        <View className="mt-4 flex-row items-center justify-between">
          <View>
            <Text className="text-[13px] font-medium text-muted-foreground">Good day,</Text>
            <Text className="text-[24px] font-bold text-foreground">{firstName}</Text>
            <Text className="text-[12px] text-muted-foreground">
              {today} · CvSU Main Campus
            </Text>
          </View>
          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={() => navigation?.navigate("Profile")}
              accessibilityRole="button"
              accessibilityLabel="View profile"
              className="h-11 w-11 items-center justify-center rounded-full bg-primary"
            >
              <Text className="text-[16px] font-bold text-primary-foreground">{initial}</Text>
            </Pressable>
          </View>
        </View>

        {/* Search */}
        <View className="mt-5 h-12 flex-row items-center rounded-2xl border border-border bg-card px-4 shadow-sm">
          <Ionicons name="search" size={18} className="text-muted-foreground" color="#737A75" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search items, categories…"
            placeholderTextColor="#8A938C"
            className="ml-3 flex-1 text-[14px] text-card-foreground"
          />
          {query ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8} accessibilityRole="button">
              <Ionicons name="close-circle" size={18} color="#8A938C" />
            </Pressable>
          ) : null}
        </View>

        {/* Action Banner (Gluestack UI v5 Card Pattern) */}
        <View className="mt-5 rounded-3xl bg-primary p-5 shadow-sm">
          <View className="mb-3 flex-row items-center self-start rounded-full bg-primary-foreground/20 px-3 py-1">
            <Ionicons name="flash" size={12} color="#FFFFFF" />
            <Text className="ml-1 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
              Report in under a minute
            </Text>
          </View>
          <Text className="text-[21px] font-bold text-primary-foreground">
            Lost something on campus?
          </Text>
          <Text className="mb-4 mt-1 text-[13px] leading-5 text-primary-foreground/80">
            Post it with a photo and a pin on the campus map. We will alert you
            when a match appears.
          </Text>
          <View className="flex-row gap-3">
            <Pressable
              onPress={() => navigation?.navigate("Report")}
              accessibilityRole="button"
              className="flex-1 flex-row items-center justify-center rounded-2xl bg-card py-3"
            >
              <Ionicons name="add-circle-outline" size={18} color="#14614A" />
              <Text className="ml-1.5 text-[13px] font-bold text-card-foreground">Report lost</Text>
            </Pressable>
            <Pressable
              onPress={() => navigation?.navigate("Report")}
              accessibilityRole="button"
              className="flex-1 flex-row items-center justify-center rounded-2xl bg-primary-foreground/15 py-3"
            >
              <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
              <Text className="ml-1.5 text-[13px] font-bold text-primary-foreground">Post found</Text>
            </Pressable>
          </View>
        </View>

        {/* Stats Grid */}
        <View className="mt-5 flex-row gap-3">
          {stats.map((stat) => {
            const isLost = stat.type === "lost";
            const isFound = stat.type === "found";
            const iconColor = isLost ? "#B42318" : isFound ? "#14614A" : "#8A938C";
            const badgeBg = isLost ? "bg-destructive/10" : isFound ? "bg-primary/10" : "bg-muted";
            return (
              <View
                key={stat.label}
                className="flex-1 rounded-2xl border border-border bg-card p-4 shadow-sm"
              >
                <View className={`h-8 w-8 items-center justify-center rounded-xl ${badgeBg}`}>
                  <Ionicons name={stat.icon} size={18} color={iconColor} />
                </View>
                <Text className="mt-3 text-[22px] font-bold text-card-foreground">{stat.value}</Text>
                <Text className="text-[12px] font-medium text-muted-foreground">{stat.label}</Text>
              </View>
            );
          })}
        </View>

        {/* Community Wall */}
        <View className="mt-7">
          <View className="mb-1 flex-row items-end justify-between">
            <Text className="text-[19px] font-bold text-foreground">Community wall</Text>
            <Pressable onPress={() => navigation?.navigate("Map")} accessibilityRole="button">
              <Text className="text-[13px] font-bold text-primary">Explore ↗</Text>
            </Pressable>
          </View>
          <Text className="mb-4 text-[12px] text-muted-foreground">
            {reports.length} report{reports.length === 1 ? "" : "s"} · updated live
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
                    className={`text-[13px] font-semibold ${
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
              <Text className="mt-2 text-[12px] text-muted-foreground">Loading reports…</Text>
            </View>
          ) : visible.length === 0 ? (
            <View className="items-center rounded-2xl border border-dashed border-border bg-card px-6 py-12">
              <View className="h-12 w-12 items-center justify-center rounded-full bg-muted">
                <Ionicons name="file-tray-outline" size={24} color="#8A938C" />
              </View>
              <Text className="mt-3 text-[14px] font-semibold text-foreground">
                Nothing here yet
              </Text>
              <Text className="mt-1 text-center text-[12px] text-muted-foreground">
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
                const badgeColor = isReturned ? "#4B554E" : isLost ? "#B42318" : "#14614A";
                const badgeText = isReturned ? "RETURNED" : isLost ? "LOST" : "FOUND";

                return (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      setClaimed(false);
                      setSelected(item);
                    }}
                    accessibilityRole="button"
                    className="rounded-2xl border border-border bg-card p-4 shadow-sm active:opacity-95"
                  >
                    <View className="mb-2 flex-row items-center justify-between">
                      <View className={`rounded-full px-2.5 py-0.5 ${badgeBg}`}>
                        <Text
                          className="text-[10px] font-extrabold tracking-wide"
                          style={{ color: badgeColor }}
                        >
                          {badgeText}
                        </Text>
                      </View>
                      <Text className="text-[11px] font-medium text-muted-foreground">
                        {timeAgo(item.created_at)}
                      </Text>
                    </View>

                    <Text className="text-[16px] font-bold text-card-foreground">
                      {item.title}
                    </Text>

                    {item.description ? (
                      <Text numberOfLines={2} className="mt-1 text-[12px] leading-4 text-muted-foreground">
                        {item.description}
                      </Text>
                    ) : null}

                    <View className="mt-3 flex-row items-center">
                      <Ionicons name="location-outline" size={13} color="#8A938C" />
                      <Text className="ml-1 text-[12px] font-medium text-muted-foreground">
                        {item.category || "Campus map"}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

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