import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../../lib/supabase";
import { useAuth } from "../../context/AuthProvider";

const STATUS = {
  pending: { label: "PENDING", bg: "#E7F0EA", color: "#14614A", icon: "time" },
  approved: { label: "APPROVED", bg: "#FDF3E3", color: "#B45309", icon: "sparkles" },
  rejected: { label: "DECLINED", bg: "#FBEAE8", color: "#B42318", icon: "close-circle" },
  completed: { label: "RETURNED", bg: "#EEF1F0", color: "#4B554E", icon: "checkmark" },
};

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

export default function ClaimsScreen() {
  const { session } = useAuth();
  const userId = session?.user?.id;
  const [tab, setTab] = useState("active");
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [withdrawing, setWithdrawing] = useState(null);
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawError, setWithdrawError] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("claims")
      .select(
        "id, status, message, created_at, report_id, claimant_id, reports(id, title, type, status, lat, lon, reporter_id, categories(label))",
      )
      .order("created_at", { ascending: false });

    if (error) {
      const fallback = await supabase
        .from("claims")
        .select("id, status, message, created_at, report_id, claimant_id, reports(id, title, type, status, lat, lon, reporter_id)")
        .order("created_at", { ascending: false });

      setClaims(fallback.data || []);
      return;
    }

    setClaims(data || []);
  }, []);

  useEffect(() => {
    let active = true;

    (async () => {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      await load().finally(() => {
        if (active) setLoading(false);
      });
    })();

    return () => {
      active = false;
    };
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const visible = useMemo(() => {
    const isDone = (claim) =>
      claim.status === "completed" || claim.status === "rejected";
    return claims.filter((claim) =>
      tab === "active" ? !isDone(claim) : isDone(claim),
    );
  }, [claims, tab]);

  // Keep the report's status in step with the claim, so the map and community
  // wall reflect what actually happened. The DB trigger does the same thing;
  // this also covers projects where the migration has not been run yet.
  async function syncReportStatus(reportId, nextStatus) {
    if (!reportId) return;

    if (nextStatus === "approved") {
      await supabase
        .from("reports")
        .update({ status: "claimed" })
        .eq("id", reportId)
        .in("status", ["open", "matched"]);
      return;
    }

    if (nextStatus === "completed") {
      await supabase
        .from("reports")
        .update({ status: "returned" })
        .eq("id", reportId)
        .neq("status", "closed");
      return;
    }

    if (nextStatus === "rejected") {
      // Recompute from the remaining claims: another approved claim keeps it
      // claimed, any other pending claim keeps it matched, otherwise it goes
      // back to open so people can claim it again.
      const { data: active } = await supabase
        .from("claims")
        .select("status")
        .eq("report_id", reportId)
        .in("status", ["approved", "completed", "pending"]);

      const rows = active || [];
      const hasApproved = rows.some(
        (row) => row.status === "approved" || row.status === "completed",
      );
      const hasPending = rows.some((row) => row.status === "pending");
      const nextReportStatus = hasApproved
        ? "claimed"
        : hasPending
          ? "matched"
          : "open";

      await supabase
        .from("reports")
        .update({ status: nextReportStatus })
        .eq("id", reportId)
        .in("status", ["open", "matched", "claimed"]);
    }
  }

  async function reviewClaim(claim, nextStatus) {
    const { error } = await supabase
      .from("claims")
      .update({ status: nextStatus })
      .eq("id", claim.id);

    if (error) {
      Alert.alert("Could not update claim", error.message);
      return;
    }

    await syncReportStatus(claim.report_id, nextStatus);
    load();
  }

  async function withdrawClaim() {
    if (!withdrawing || withdrawBusy) return;

    setWithdrawBusy(true);
    setWithdrawError("");

    const { error } = await supabase
      .from("claims")
      .delete()
      .eq("id", withdrawing.id)
      .eq("claimant_id", userId);

    setWithdrawBusy(false);

    if (error) {
      setWithdrawError(error.message);
      return;
    }

    setWithdrawing(null);
    load();
  }

  return (
    <SafeAreaView className="flex-1 bg-[#F7F3EA]">
      <ScrollView
        className="px-4"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 110 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#14614A"
          />
        }
      >
        <View className="mt-3">
          <Text className="text-[11px] font-semibold tracking-widest text-primary">
            YOUR MATCHES
          </Text>
          <Text className="mt-1 text-[25px] font-bold text-gray-900">Claims</Text>
          <Text className="mt-1 text-[13px] text-gray-500">
            Confirm a match to get your item back safely.
          </Text>
        </View>

        <View className="mt-5 flex-row rounded-2xl bg-black/5 p-1">
          {[
            { key: "active", label: "Active" },
            { key: "completed", label: "Completed" },
          ].map((option) => {
            const active = tab === option.key;
            return (
              <Pressable
                key={option.key}
                onPress={() => setTab(option.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                className={`h-11 flex-1 items-center justify-center rounded-xl ${
                  active ? "bg-white" : ""
                }`}
              >
                <Text
                  className={`text-[14px] font-semibold ${
                    active ? "text-gray-900" : "text-gray-400"
                  }`}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {loading ? (
          <View className="mt-14 items-center">
            <ActivityIndicator color="#14614A" />
            <Text className="mt-2 text-[12px] text-gray-500">Loading claims…</Text>
          </View>
        ) : visible.length === 0 ? (
          <View className="mt-16 items-center px-6">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-primary/10">
              <Ionicons name="documents-outline" size={26} color="#14614A" />
            </View>
            <Text className="mt-3 text-[16px] font-semibold text-gray-800">
              Nothing here yet
            </Text>
            <Text className="mt-1 text-center text-[12px] text-gray-500">
              Claims you open or receive on your reports will show up in this
              list.
            </Text>
          </View>
        ) : (
          <View className="mt-4 gap-3">
            {visible.map((claim) => {
              const meta = STATUS[claim.status] || STATUS.pending;
              const report = claim.reports || {};
              const isOwner = report.reporter_id === userId;
              const isClaimant = claim.claimant_id === userId;
              const canReview = isOwner && claim.status === "pending";

              return (
                <View
                  key={claim.id}
                  className="rounded-2xl border border-[#E4E6D8] bg-white p-4"
                >
                  <View className="flex-row items-center justify-between">
                    <View
                      className="flex-row items-center rounded-full px-2 py-0.5"
                      style={{ backgroundColor: meta.bg }}
                    >
                      <Ionicons name={meta.icon} size={11} color={meta.color} />
                      <Text
                        className="ml-1 text-[9px] font-bold tracking-wide"
                        style={{ color: meta.color }}
                      >
                        {meta.label}
                      </Text>
                    </View>
                    <Text className="text-[11px] text-gray-400">
                      {timeAgo(claim.created_at)}
                    </Text>
                  </View>

                  <Text className="mt-2 text-[15px] font-bold text-gray-900">
                    {report.title || "Reported item"}
                  </Text>

                  <View className="mt-1 flex-row items-center">
                    <Ionicons name="location-outline" size={13} color="#8A938C" />
                    <Text className="ml-1 text-[12px] text-gray-500">
                      {report.lat != null && report.lon != null
                        ? `${Number(report.lat).toFixed(5)}, ${Number(report.lon).toFixed(5)}`
                        : "Campus map"}
                    </Text>
                  </View>

                  {claim.message ? (
                    <View className="mt-3 flex-row items-center rounded-xl bg-[#FBFBF6] px-3 py-2">
                      <Ionicons
                        name="chatbubble-ellipses-outline"
                        size={15}
                        color="#8A938C"
                      />
                      <Text className="ml-2 flex-1 text-[12px] text-gray-600">
                        {claim.message}
                      </Text>
                    </View>
                  ) : null}

                  {canReview ? (
                    <View className="mt-3 flex-row gap-2">
                      <Pressable
                        onPress={() => reviewClaim(claim, "approved")}
                        className="h-11 flex-1 flex-row items-center justify-center rounded-xl bg-primary active:opacity-90"
                      >
                        <Ionicons name="checkmark" size={15} color="#fff" />
                        <Text className="ml-1 text-[13px] font-semibold text-white">
                          Approve
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => reviewClaim(claim, "rejected")}
                        className="h-11 flex-1 flex-row items-center justify-center rounded-xl border border-[#E4E6D8] bg-white active:opacity-90"
                      >
                        <Text className="text-[13px] font-semibold text-[#B42318]">
                          Decline
                        </Text>
                      </Pressable>
                    </View>
                  ) : claim.status === "approved" && isOwner ? (
                    <Pressable
                      onPress={() => reviewClaim(claim, "completed")}
                      className="mt-3 h-11 flex-row items-center justify-center rounded-xl bg-[#0E4A38] active:opacity-90"
                    >
                      <Text className="text-[13px] font-semibold text-white">
                        Mark as handed over
                      </Text>
                    </Pressable>
                  ) : claim.status === "completed" ? (
                    <View className="mt-3 h-11 flex-row items-center justify-center rounded-xl bg-[#EEF1F0]">
                      <Ionicons name="checkmark-circle" size={16} color="#4B554E" />
                      <Text className="ml-1.5 text-[13px] font-semibold text-[#4B554E]">
                        Completed
                      </Text>
                    </View>
                  ) : (
                    <>
                      <View className="mt-3 flex-row items-center rounded-xl bg-[#FBFBF6] px-3 py-2.5">
                        <Ionicons
                          name="information-circle-outline"
                          size={15}
                          color="#8A938C"
                        />
                        <Text className="ml-2 flex-1 text-[12px] text-gray-600">
                          {isOwner
                            ? "Waiting for you to review this claim."
                            : "Waiting for the finder to confirm."}
                        </Text>
                      </View>

                      {isClaimant && claim.status === "pending" ? (
                        <Pressable
                          onPress={() => {
                            setWithdrawError("");
                            setWithdrawing(claim);
                          }}
                          accessibilityRole="button"
                          className="mt-2 h-10 flex-row items-center justify-center rounded-xl border border-[#E4E6D8] bg-white active:opacity-90"
                        >
                          <Ionicons
                            name="arrow-undo-outline"
                            size={14}
                            color="#B42318"
                          />
                          <Text className="ml-1.5 text-[12px] font-semibold text-[#B42318]">
                            Withdraw claim
                          </Text>
                        </Pressable>
                      ) : null}
                    </>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={Boolean(withdrawing)}
        transparent
        animationType="fade"
        onRequestClose={() => setWithdrawing(null)}
      >
        <View className="flex-1 items-center justify-center bg-foreground/40 px-6">
          <View className="w-full rounded-2xl bg-card p-5">
            <Text className="text-lg font-bold text-foreground">
              Withdraw this claim?
            </Text>
            <Text className="mt-1.5 text-[13px] leading-5 text-muted-foreground">
              This removes your claim on &#8220;{withdrawing?.reports?.title || "this item"}
              &#8221;. You can send a new claim later while the report is still
              open.
            </Text>

            {withdrawError ? (
              <View className="mt-3 flex-row items-center rounded-xl bg-destructive/10 px-3 py-2.5">
                <Ionicons name="alert-circle" size={16} color="#B42318" />
                <Text className="ml-2 flex-1 text-[12px] text-destructive">
                  {withdrawError}
                </Text>
              </View>
            ) : null}

            <View className="mt-4 flex-row gap-2">
              <Pressable
                onPress={() => setWithdrawing(null)}
                disabled={withdrawBusy}
                accessibilityRole="button"
                className="h-11 flex-1 items-center justify-center rounded-xl border border-border bg-card"
              >
                <Text className="text-[13px] font-semibold text-foreground">
                  Keep claim
                </Text>
              </Pressable>
              <Pressable
                onPress={withdrawClaim}
                disabled={withdrawBusy}
                accessibilityRole="button"
                className={`h-11 flex-1 flex-row items-center justify-center rounded-xl bg-destructive ${
                  withdrawBusy ? "opacity-60" : "active:opacity-90"
                }`}
              >
                {withdrawBusy ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text className="text-[13px] font-semibold text-white">
                    Withdraw
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
