import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";

import { useAuth } from "../../context/AuthProvider";
import { supabase } from "../../lib/supabase";
import DateField, {
  dateInputToIso,
  isoToDateInput,
} from "../../components/DateField";

const MENU = [
  { key: "reports", label: "My reports", icon: "list-outline" },
  { key: "saved", label: "Saved items", icon: "bookmark-outline" },
  { key: "notifications", label: "Notifications", icon: "notifications-outline" },
  { key: "privacy", label: "Privacy & safety", icon: "shield-checkmark-outline" },
  { key: "help", label: "Help center", icon: "help-circle-outline" },
];

const PANEL_TITLES = {
  reports: "My reports",
  saved: "Saved items",
  notifications: "Notifications",
  privacy: "Privacy & safety",
  help: "Help center",
  edit: "Edit profile",
};

const REPORT_STATUS = {
  open: { label: "OPEN", badge: "bg-primary/10", text: "text-primary" },
  matched: { label: "MATCHED", badge: "bg-accent/10", text: "text-accent" },
  claimed: { label: "CLAIMED", badge: "bg-accent/10", text: "text-accent" },
  returned: {
    label: "RETURNED",
    badge: "bg-muted",
    text: "text-muted-foreground",
  },
  closed: {
    label: "CLOSED",
    badge: "bg-muted",
    text: "text-muted-foreground",
  },
};

const NOTIFICATION_ICON = {
  claim: "hand-left-outline",
  claim_status: "checkmark-circle-outline",
  match: "sparkles-outline",
  system: "information-circle-outline",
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

function typeStyle(type) {
  return type === "found"
    ? "bg-primary/10 text-primary"
    : "bg-destructive/10 text-destructive";
}

function EmptyState({ icon, title, body }) {
  return (
    <View className="mt-10 items-center px-6">
      <View className="h-14 w-14 items-center justify-center rounded-full bg-muted">
        <Ionicons name={icon} size={26} color="#8A938C" />
      </View>
      <Text className="mt-3 text-base font-semibold text-foreground">{title}</Text>
      <Text className="mt-1 text-center text-xs leading-5 text-muted-foreground">
        {body}
      </Text>
    </View>
  );
}

export default function ProfileScreen({ navigation }) {
  const { session, profile, signOut, refreshProfile } = useAuth();
  const [counts, setCounts] = useState({ reports: 0, saved: 0 });
  const [unread, setUnread] = useState(0);
  const [panel, setPanel] = useState(null);
  const [panelLoading, setPanelLoading] = useState(false);
  const [panelError, setPanelError] = useState("");
  const [reports, setReports] = useState([]);
  const [saved, setSaved] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [editName, setEditName] = useState("");
  const [editProgram, setEditProgram] = useState("");
  const [editStudentNo, setEditStudentNo] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Avatar upload
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState("");

  // Edit-report sheet
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({
    title: "",
    description: "",
    type: "lost",
    category: "",
    occurred: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmReturn, setConfirmReturn] = useState(false);
  const [categoryOptions, setCategoryOptions] = useState([]);

  const userId = session?.user?.id;

  const loadSummary = useCallback(async () => {
    if (!userId) return;

    const [reportsResult, savedResult, unreadResult] = await Promise.all([
      supabase.from("reports").select("id").eq("reporter_id", userId),
      supabase.from("saved_reports").select("report_id").eq("user_id", userId),
      supabase
        .from("notifications")
        .select("id")
        .eq("user_id", userId)
        .is("read_at", null),
    ]);

    if (reportsResult.data) {
      setCounts((current) => ({
        ...current,
        reports: reportsResult.data.length,
      }));
    }
    if (savedResult.data) {
      setCounts((current) => ({ ...current, saved: savedResult.data.length }));
    }
    if (unreadResult.data) {
      setUnread(unreadResult.data.length);
    }
  }, [userId]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    supabase
      .from("categories")
      .select("id, label")
      .order("id")
      .then(({ data }) => {
        if (active && data) setCategoryOptions(data);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!panel || !userId) return;
    let active = true;

    setPanelError("");

    if (panel === "edit") {
      setEditName(profile?.full_name || "");
      setEditProgram(profile?.program || "");
      setEditStudentNo(profile?.student_no || "");
      setPanelLoading(false);
      return () => {
        active = false;
      };
    }

    setPanelLoading(true);

    async function loadPanel() {
      if (panel === "reports") {
        const withCategory = await supabase
          .from("reports")
          .select(
            "id, title, description, type, status, created_at, occurred_at, category_id, categories(label)",
          )
          .eq("reporter_id", userId)
          .order("created_at", { ascending: false });

        const rows = withCategory.error
          ? (
              await supabase
                .from("reports")
                .select(
                  "id, title, description, type, status, created_at, occurred_at, category_id",
                )
                .eq("reporter_id", userId)
                .order("created_at", { ascending: false })
            ).data
          : withCategory.data;

        if (active) setReports(rows || []);
      }

      if (panel === "saved") {
        const withCategory = await supabase
          .from("saved_reports")
          .select(
            "created_at, reports(id, title, type, status, created_at, categories(label))",
          )
          .eq("user_id", userId)
          .order("created_at", { ascending: false });

        const rows = withCategory.error
          ? (
              await supabase
                .from("saved_reports")
                .select(
                  "created_at, reports(id, title, type, status, created_at)",
                )
                .eq("user_id", userId)
                .order("created_at", { ascending: false })
            ).data
          : withCategory.data;

        if (active) setSaved(rows || []);
      }

      if (panel === "notifications") {
        const { data, error } = await supabase
          .from("notifications")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(60);

        if (active) {
          if (error) {
            setPanelError("Could not load notifications right now.");
          } else {
            setNotifications(data || []);
          }
        }
      }

      if (active) setPanelLoading(false);
    }

    loadPanel();

    return () => {
      active = false;
    };
  }, [panel, userId, profile]);

  function openPanel(key) {
    setPanelError("");
    setPanel(key);
  }

  function closePanel() {
    setPanel(null);
    setPanelError("");
    setPanelLoading(false);
  }

  async function markRead(notification) {
    if (notification.read_at) return;

    const readAt = new Date().toISOString();
    setNotifications((current) =>
      current.map((row) =>
        row.id === notification.id ? { ...row, read_at: readAt } : row,
      ),
    );
    setUnread((current) => Math.max(0, current - 1));

    await supabase
      .from("notifications")
      .update({ read_at: readAt })
      .eq("id", notification.id)
      .eq("user_id", userId);
  }

  async function markAllRead() {
    const readAt = new Date().toISOString();
    setNotifications((current) =>
      current.map((row) => ({ ...row, read_at: row.read_at || readAt })),
    );
    setUnread(0);

    await supabase
      .from("notifications")
      .update({ read_at: readAt })
      .eq("user_id", userId)
      .is("read_at", null);
  }

  async function openNotification(notification) {
    await markRead(notification);

    if (
      notification.type === "claim" ||
      notification.type === "claim_status"
    ) {
      closePanel();
      navigation?.navigate("Claims");
      return;
    }

    if (notification.report_id) {
      closePanel();
      navigation?.navigate("Home", { reportId: notification.report_id });
    }
  }

  async function pickAvatar() {
    if (avatarUploading) return;

    try {
      if (Platform.OS !== "web") {
        const permission =
          await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          setAvatarError("Allow photo access to change your photo.");
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      if (result.canceled || !result.assets?.[0]?.uri) return;

      setAvatarUploading(true);
      setAvatarError("");

      const uri = result.assets[0].uri;
      const response = await fetch(uri);
      const buffer = await response.arrayBuffer();
      const mime = response.headers?.get?.("content-type") || "";
      const fromUri = /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(uri)?.[1];
      const extension = (
        fromUri || (mime.includes("png") ? "png" : "jpg")
      )
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      const path = `${userId}/avatar-${Date.now()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("report-photos")
        .upload(path, buffer, {
          contentType: mime.startsWith("image/") ? mime : `image/${extension}`,
          upsert: false,
        });

      if (uploadError) {
        setAvatarError("Could not upload your photo. Try again.");
        return;
      }

      const { data } = supabase.storage
        .from("report-photos")
        .getPublicUrl(path);
      const avatarUrl = data?.publicUrl ?? null;
      if (!avatarUrl) return;

      const { error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: avatarUrl })
        .eq("id", userId);

      if (updateError) {
        // Older databases do not have profiles.avatar_url yet; keep the photo
        // in auth metadata so the feature still works.
        const { error: metaError } = await supabase.auth.updateUser({
          data: { avatar_url: avatarUrl },
        });

        if (metaError) {
          setAvatarError("Could not save your photo. Try again.");
          return;
        }
      }

      await refreshProfile();
    } catch {
      setAvatarError("Could not open the photo picker.");
    } finally {
      setAvatarUploading(false);
    }
  }

  async function removeSaved(entry) {
    const reportId = entry.reports?.id || entry.report_id;
    if (!reportId) return;

    setSaved((current) =>
      current.filter(
        (row) => (row.reports?.id || row.report_id) !== reportId,
      ),
    );
    setCounts((current) => ({
      ...current,
      saved: Math.max(0, current.saved - 1),
    }));

    await supabase
      .from("saved_reports")
      .delete()
      .eq("user_id", userId)
      .eq("report_id", reportId);
  }

  function openEdit(report) {
    setEditing(report);
    setEditForm({
      title: report.title || "",
      description: report.description || "",
      type: report.type === "found" ? "found" : "lost",
      category: report.categories?.label || "",
      occurred: isoToDateInput(report.occurred_at),
    });
    setEditError("");
    setConfirmDelete(false);
    setConfirmReturn(false);
  }

  function closeEdit() {
    setEditing(null);
    setEditError("");
    setConfirmDelete(false);
    setConfirmReturn(false);
  }

  function patchReport(reportId, patch) {
    setReports((current) =>
      current.map((row) => (row.id === reportId ? { ...row, ...patch } : row)),
    );
  }

  async function saveEdit() {
    if (!editing || savingEdit) return;

    const cleanTitle = editForm.title.trim();
    if (cleanTitle.length < 3) {
      setEditError("Title must be at least 3 characters long.");
      return;
    }
    if (cleanTitle.length > 120) {
      setEditError("Title must be at most 120 characters long.");
      return;
    }

    const occurredIso = editForm.occurred.trim()
      ? dateInputToIso(editForm.occurred)
      : null;
    if (editForm.occurred.trim() && !occurredIso) {
      setEditError("Enter the date as YYYY-MM-DD, or tap Today.");
      return;
    }

    const categoryRow = categoryOptions.find(
      (row) => row.label === editForm.category,
    );

    setSavingEdit(true);
    setEditError("");

    const { error } = await supabase
      .from("reports")
      .update({
        title: cleanTitle,
        description: editForm.description.trim(),
        type: editForm.type,
        category_id: categoryRow?.id ?? null,
        occurred_at: occurredIso,
      })
      .eq("id", editing.id)
      .eq("reporter_id", userId);

    setSavingEdit(false);

    if (error) {
      setEditError(error.message);
      return;
    }

    patchReport(editing.id, {
      title: cleanTitle,
      description: editForm.description.trim(),
      type: editForm.type,
      category_id: categoryRow?.id ?? null,
      occurred_at: occurredIso,
      categories: categoryRow ? { label: categoryRow.label } : null,
    });
    closeEdit();
  }

  async function deleteReport() {
    if (!editing || savingEdit) return;

    setSavingEdit(true);
    setEditError("");

    const { error } = await supabase
      .from("reports")
      .delete()
      .eq("id", editing.id)
      .eq("reporter_id", userId);

    setSavingEdit(false);

    if (error) {
      setEditError(error.message);
      return;
    }

    setReports((current) => current.filter((row) => row.id !== editing.id));
    setCounts((current) => ({
      ...current,
      reports: Math.max(0, current.reports - 1),
    }));
    closeEdit();
  }

  async function markReturned() {
    if (!editing || savingEdit) return;

    setSavingEdit(true);
    setEditError("");

    const { error } = await supabase
      .from("reports")
      .update({ status: "returned" })
      .eq("id", editing.id)
      .eq("reporter_id", userId);

    if (error) {
      setSavingEdit(false);
      setEditError(error.message);
      return;
    }

    // Any claims still waiting no longer matter once the owner has the item back.
    await supabase
      .from("claims")
      .update({ status: "rejected" })
      .eq("report_id", editing.id)
      .eq("status", "pending");

    setSavingEdit(false);
    patchReport(editing.id, { status: "returned" });
    closeEdit();
  }

  async function saveProfile() {
    if (savingProfile) return;

    const cleanName = editName.trim();
    if (cleanName.length < 2) {
      setPanelError("Enter your full name.");
      return;
    }

    setSavingProfile(true);
    setPanelError("");

    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: cleanName,
        program: editProgram.trim() || null,
        student_no: editStudentNo.trim() || null,
      })
      .eq("id", userId);

    setSavingProfile(false);

    if (error) {
      setPanelError(error.message);
      return;
    }

    await refreshProfile();
    closePanel();
  }

  const name = profile?.full_name || "Student";
  const email = profile?.email || session?.user?.email || "";
  const program = profile?.program || "CvSU Main Campus";
  const initial = name.trim().charAt(0).toUpperCase() || "S";
  // The column is the source of truth once the migration is applied; fall back
  // to auth metadata so avatars still work on an un-migrated database.
  const avatarUrl =
    profile?.avatar_url || session?.user?.user_metadata?.avatar_url || "";

  const menu = MENU.map((item) => {
    if (item.key === "reports") {
      return { ...item, hint: String(counts.reports) };
    }
    if (item.key === "saved") {
      return { ...item, hint: counts.saved ? String(counts.saved) : "" };
    }
    if (item.key === "notifications") {
      return { ...item, hint: unread ? `${unread} new` : "Up to date" };
    }
    return { ...item, hint: "" };
  });

  function renderReports() {
    if (reports.length === 0) {
      return (
        <EmptyState
          icon="list-outline"
          title="No reports yet"
          body="Items you report as lost or found will be listed here."
        />
      );
    }

    return (
      <View className="mt-4 gap-2">
        {reports.map((report) => {
          const status = REPORT_STATUS[report.status] || REPORT_STATUS.open;
          return (
            <Pressable
              key={report.id}
              onPress={() => openEdit(report)}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${report.title || "report"}`}
              className="rounded-2xl border border-border bg-card p-4 active:opacity-90"
            >
              <View className="flex-row items-center justify-between">
                <View
                  className={`rounded-full px-2 py-0.5 ${typeStyle(
                    report.type,
                  )}`}
                >
                  <Text className="text-[9px] font-bold tracking-wide">
                    {String(report.type || "lost").toUpperCase()}
                  </Text>
                </View>
                <Text className="text-[11px] text-muted-foreground">
                  {timeAgo(report.created_at)}
                </Text>
              </View>

              <Text className="mt-2 text-sm font-bold text-card-foreground">
                {report.title || "Reported item"}
              </Text>

              <View className="mt-2 flex-row items-center justify-between">
                <Text className="text-[12px] text-muted-foreground">
                  {report.categories?.label || "Uncategorised"}
                </Text>
                <View className={`rounded-full px-2 py-0.5 ${status.badge}`}>
                  <Text
                    className={`text-[9px] font-bold tracking-wide ${status.text}`}
                  >
                    {status.label}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    );
  }

  function renderSaved() {
    if (saved.length === 0) {
      return (
        <EmptyState
          icon="bookmark-outline"
          title="Nothing saved yet"
          body="Bookmark reports from the map or community wall to keep them here."
        />
      );
    }

    return (
      <View className="mt-4 gap-2">
        {saved.map((entry) => {
          const report = entry.reports;
          if (!report) return null;
          return (
            <View
              key={`${report.id}-${entry.created_at}`}
              className="flex-row items-center rounded-2xl border border-border bg-card p-3"
            >
              <Pressable
                onPress={() => {
                  closePanel();
                  navigation?.navigate("Home", { reportId: report.id });
                }}
                accessibilityRole="button"
                accessibilityLabel={`Open ${report.title || "saved item"}`}
                className="flex-1 flex-row items-center active:opacity-90"
              >
                <View
                  className={`h-9 w-9 items-center justify-center rounded-xl ${typeStyle(
                    report.type,
                  )}`}
                >
                  <Ionicons
                    name={report.type === "found" ? "checkmark" : "alert"}
                    size={17}
                    color={report.type === "found" ? "#14614A" : "#B42318"}
                  />
                </View>
                <View className="ml-3 flex-1">
                  <Text
                    numberOfLines={1}
                    className="text-sm font-semibold text-card-foreground"
                  >
                    {report.title || "Reported item"}
                  </Text>
                  <Text className="mt-0.5 text-[11px] text-muted-foreground">
                    {report.categories?.label || "Campus map"} ·{" "}
                    {timeAgo(report.created_at)}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => removeSaved(entry)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Remove saved item"
                className="h-9 w-9 items-center justify-center rounded-full bg-muted"
              >
                <Ionicons name="bookmark" size={16} color="#14614A" />
              </Pressable>
            </View>
          );
        })}
      </View>
    );
  }

  function renderNotifications() {
    if (notifications.length === 0) {
      return (
        <EmptyState
          icon="notifications-outline"
          title="No notifications yet"
          body="Claims and status changes on your reports will appear here."
        />
      );
    }

    return (
      <View className="mt-4 gap-2">
        {notifications.map((notification) => {
          const unreadNotification = !notification.read_at;
          return (
            <Pressable
              key={notification.id}
              onPress={() => openNotification(notification)}
              accessibilityRole="button"
              className={`flex-row rounded-2xl border p-3 ${
                unreadNotification
                  ? "border-primary/20 bg-primary/5"
                  : "border-border bg-card"
              }`}
            >
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
                <Ionicons
                  name={
                    NOTIFICATION_ICON[notification.type] ||
                    "notifications-outline"
                  }
                  size={17}
                  color="#14614A"
                />
              </View>
              <View className="ml-3 flex-1">
                <View className="flex-row items-center">
                  <Text className="flex-1 text-[13px] font-semibold text-card-foreground">
                    {notification.title}
                  </Text>
                  {unreadNotification ? (
                    <View className="ml-2 h-2 w-2 rounded-full bg-primary" />
                  ) : null}
                </View>
                {notification.body ? (
                  <Text
                    numberOfLines={2}
                    className="mt-0.5 text-[12px] leading-4 text-muted-foreground"
                  >
                    {notification.body}
                  </Text>
                ) : null}
                <Text className="mt-1 text-[10px] text-muted-foreground">
                  {timeAgo(notification.created_at)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    );
  }

  function renderPrivacy() {
    return (
      <View className="mt-4 gap-3">
        <View className="rounded-2xl border border-border bg-card p-4">
          <View className="flex-row items-center">
            <Ionicons name="eye-outline" size={17} color="#14614A" />
            <Text className="ml-2 text-sm font-semibold text-card-foreground">
              What other students see
            </Text>
          </View>
          <Text className="mt-2 text-[12px] leading-5 text-muted-foreground">
            Your name is shown on claims you send. Your email and student number
            stay private and are only visible to you.
          </Text>
        </View>

        <View className="rounded-2xl border border-border bg-card p-4">
          <View className="flex-row items-center">
            <Ionicons name="location-outline" size={17} color="#14614A" />
            <Text className="ml-2 text-sm font-semibold text-card-foreground">
              Location data
            </Text>
          </View>
          <Text className="mt-2 text-[12px] leading-5 text-muted-foreground">
            Reports use the pin you drop on the campus map. TraceOn does not
            track your live GPS location.
          </Text>
        </View>

        <View className="rounded-2xl border border-border bg-card p-4">
          <View className="flex-row items-center">
            <Ionicons name="shield-checkmark-outline" size={17} color="#14614A" />
            <Text className="ml-2 text-sm font-semibold text-card-foreground">
              Account security
            </Text>
          </View>
          <Text className="mt-2 text-[12px] leading-5 text-muted-foreground">
            Only @cvsu.edu.ph accounts can join. Sign out on shared devices and
            never share your password or verification codes.
          </Text>
        </View>
      </View>
    );
  }

  function renderHelp() {
    const items = [
      {
        icon: "search-outline",
        title: "Finding a lost item",
        body: "Search the community wall, filter by Lost or Found, or open the campus map and tap a pin.",
      },
      {
        icon: "hand-left-outline",
        title: "Claiming an item",
        body: "Open a report and send a claim. The person who posted it reviews your claim and arranges the handover.",
      },
      {
        icon: "notifications-outline",
        title: "Missing a notification",
        body: "Open Notifications from your profile. Claim updates are stored there even if you were offline.",
      },
    ];

    return (
      <View className="mt-4 gap-2">
        {items.map((item) => (
          <View
            key={item.title}
            className="rounded-2xl border border-border bg-card p-4"
          >
            <View className="flex-row items-center">
              <Ionicons name={item.icon} size={16} color="#14614A" />
              <Text className="ml-2 text-sm font-semibold text-card-foreground">
                {item.title}
              </Text>
            </View>
            <Text className="mt-2 text-[12px] leading-5 text-muted-foreground">
              {item.body}
            </Text>
          </View>
        ))}

        <Pressable
          onPress={() =>
            Linking.openURL(
              "mailto:support@traceon.app?subject=TraceOn%20help",
            )
          }
          accessibilityRole="button"
          className="mt-2 h-12 flex-row items-center justify-center rounded-2xl bg-primary"
        >
          <Ionicons name="mail-outline" size={17} color="#FFFFFF" />
          <Text className="ml-2 text-sm font-semibold text-primary-foreground">
            Email support
          </Text>
        </Pressable>
      </View>
    );
  }

  function renderEdit() {
    return (
      <View className="mt-4">
        <View className="rounded-2xl border border-border bg-card p-4">
          <Text className="text-[11px] font-semibold tracking-widest text-muted-foreground">
            FULL NAME
          </Text>
          <TextInput
            value={editName}
            onChangeText={setEditName}
            placeholder="Your full name"
            placeholderTextColor="#8A938C"
            className="mt-2 h-12 rounded-xl border border-input bg-background px-4 text-sm text-foreground"
          />

          <Text className="mt-4 text-[11px] font-semibold tracking-widest text-muted-foreground">
            PROGRAM / YEAR
          </Text>
          <TextInput
            value={editProgram}
            onChangeText={setEditProgram}
            placeholder="e.g. BSIT 3-7"
            placeholderTextColor="#8A938C"
            className="mt-2 h-12 rounded-xl border border-input bg-background px-4 text-sm text-foreground"
          />

          <Text className="mt-4 text-[11px] font-semibold tracking-widest text-muted-foreground">
            STUDENT NUMBER
          </Text>
          <TextInput
            value={editStudentNo}
            onChangeText={setEditStudentNo}
            placeholder="Optional"
            placeholderTextColor="#8A938C"
            keyboardType="numeric"
            className="mt-2 h-12 rounded-xl border border-input bg-background px-4 text-sm text-foreground"
          />

          <Text className="mt-4 text-[11px] leading-4 text-muted-foreground">
            Email addresses are managed by your CvSU account and cannot be
            changed here.
          </Text>
        </View>

        {panelError ? (
          <View className="mt-3 flex-row items-center rounded-xl bg-destructive/10 px-3 py-2.5">
            <Ionicons name="alert-circle" size={16} color="#B42318" />
            <Text className="ml-2 flex-1 text-[12px] text-destructive">
              {panelError}
            </Text>
          </View>
        ) : null}

        <Pressable
          onPress={saveProfile}
          disabled={savingProfile}
          accessibilityRole="button"
          className={`mt-4 h-12 flex-row items-center justify-center rounded-2xl bg-primary ${
            savingProfile ? "opacity-60" : "active:opacity-90"
          }`}
        >
          {savingProfile ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="checkmark" size={17} color="#FFFFFF" />
              <Text className="ml-2 text-sm font-semibold text-primary-foreground">
                Save changes
              </Text>
            </>
          )}
        </Pressable>
      </View>
    );
  }

  function renderPanel() {
    if (panel === "reports") return renderReports();
    if (panel === "saved") return renderSaved();
    if (panel === "notifications") return renderNotifications();
    if (panel === "privacy") return renderPrivacy();
    if (panel === "help") return renderHelp();
    if (panel === "edit") return renderEdit();
    return null;
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="px-4"
        showsVerticalScrollIndicator={false}
        contentContainerClassName="pb-7"
      >
        <View className="mt-3">
          <Text className="text-xs font-semibold tracking-widest text-primary">
            ACCOUNT
          </Text>
          <Text className="mt-1 text-xl font-bold text-foreground">
            Profile
          </Text>
        </View>

        {/* Identity card */}
        <View className="mt-4 rounded-2xl bg-primary p-5">
          <View className="flex-row items-center">
            <Pressable
              onPress={pickAvatar}
              disabled={avatarUploading}
              accessibilityRole="button"
              accessibilityLabel="Change profile photo"
              className="h-14 w-14"
            >
              <View className="h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-primary-foreground/15">
                {avatarUrl ? (
                  <Image
                    source={{ uri: avatarUrl }}
                    className="h-full w-full"
                    resizeMode="cover"
                  />
                ) : (
                  <Text className="text-[22px] font-bold text-primary-foreground">
                    {initial}
                  </Text>
                )}
              </View>

              <View className="absolute -bottom-0.5 -right-0.5 h-6 w-6 items-center justify-center rounded-full border-2 border-primary bg-primary-foreground">
                {avatarUploading ? (
                  <ActivityIndicator size="small" color="#14614A" />
                ) : (
                  <Ionicons name="camera" size={12} color="#14614A" />
                )}
              </View>
            </Pressable>
            <View className="ml-3 flex-1">
              <Text className="text-[18px] font-bold text-primary-foreground">
                {name}
              </Text>
              <Text className="mt-0.5 text-[12px] text-primary-foreground/70">
                {email}
              </Text>
            </View>
            <Pressable
              onPress={() => openPanel("edit")}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
              className="h-9 w-9 items-center justify-center rounded-full bg-primary-foreground/15"
            >
              <Ionicons name="pencil" size={15} color="#FFFFFF" />
            </Pressable>
          </View>

          <View className="mt-4 flex-row items-center rounded-xl bg-primary-foreground/10 px-3 py-2">
            <Ionicons name="school-outline" size={15} color="#FFFFFF" />
            <Text className="ml-2 text-[12px] text-primary-foreground/80">
              {program}
            </Text>
          </View>

          {avatarError ? (
            <View className="mt-2 flex-row items-center rounded-xl bg-primary-foreground/10 px-3 py-2">
              <Ionicons name="alert-circle" size={14} color="#FFFFFF" />
              <Text className="ml-2 flex-1 text-[11px] text-primary-foreground/90">
                {avatarError}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Menu */}
        <View className="mt-4 overflow-hidden rounded-2xl border border-border bg-card">
          {menu.map((item, index) => (
            <Pressable
              key={item.key}
              onPress={() => openPanel(item.key)}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              className={`flex-row items-center px-4 py-3.5 ${
                index < menu.length - 1 ? "border-b border-border" : ""
              }`}
            >
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-muted">
                <Ionicons name={item.icon} size={18} color="#14614A" />
              </View>
              <Text className="ml-3 flex-1 text-sm font-medium text-card-foreground">
                {item.label}
              </Text>
              {item.key === "notifications" && unread ? (
                <View className="mr-2 h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5">
                  <Text className="text-[10px] font-bold text-primary-foreground">
                    {unread > 9 ? "9+" : unread}
                  </Text>
                </View>
              ) : item.hint ? (
                <Text className="mr-2 text-[12px] text-muted-foreground">
                  {item.hint}
                </Text>
              ) : null}
              <Ionicons name="chevron-forward" size={16} color="#C2C7C3" />
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={signOut}
          accessibilityRole="button"
          accessibilityLabel="Sign out"
          className="mt-4 h-12 w-full flex-row items-center justify-center rounded-2xl border border-border bg-card"
        >
          <Ionicons name="log-out-outline" size={18} color="#B42318" />
          <Text
            numberOfLines={1}
            className="ml-2 shrink-0 text-sm font-semibold text-destructive"
          >
            Sign out
          </Text>
        </Pressable>

        <Text className="mt-4 text-center text-[11px] text-muted-foreground">
          TraceOn · CvSU Main Campus
        </Text>
      </ScrollView>

      <Modal
        visible={Boolean(panel)}
        animationType="slide"
        onRequestClose={closePanel}
      >
        <SafeAreaView className="flex-1 bg-background">
          <View className="flex-row items-center border-b border-border px-4 py-3">
            <Pressable
              onPress={closePanel}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              className="h-9 w-9 items-center justify-center rounded-full bg-card"
            >
              <Ionicons name="chevron-back" size={20} color="#0E4A38" />
            </Pressable>
            <Text className="ml-3 flex-1 text-lg font-bold text-foreground">
              {PANEL_TITLES[panel] || "Profile"}
            </Text>
            {panel === "notifications" && unread ? (
              <Pressable
                onPress={markAllRead}
                hitSlop={8}
                accessibilityRole="button"
              >
                <Text className="text-[12px] font-semibold text-primary">
                  Mark all read
                </Text>
              </Pressable>
            ) : null}
          </View>

          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            className="flex-1"
          >
            <ScrollView
              className="px-4"
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="pb-8"
            >
              {panelLoading ? (
                <View className="mt-16 items-center">
                  <ActivityIndicator color="#14614A" />
                  <Text className="mt-2 text-[12px] text-muted-foreground">
                    Loading…
                  </Text>
                </View>
              ) : panelError && panel !== "edit" ? (
                <View className="mt-6 flex-row items-center rounded-xl bg-destructive/10 px-3 py-2.5">
                  <Ionicons name="alert-circle" size={16} color="#B42318" />
                  <Text className="ml-2 flex-1 text-[12px] text-destructive">
                    {panelError}
                  </Text>
                </View>
              ) : (
                renderPanel()
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      <Modal
        visible={Boolean(editing)}
        animationType="slide"
        onRequestClose={closeEdit}
      >
        <SafeAreaView className="flex-1 bg-background">
          <View className="flex-row items-center border-b border-border px-4 py-3">
            <Pressable
              onPress={closeEdit}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close editor"
              className="h-9 w-9 items-center justify-center rounded-full bg-card"
            >
              <Ionicons name="close" size={20} color="#0E4A38" />
            </Pressable>
            <Text className="ml-3 flex-1 text-lg font-bold text-foreground">
              Edit report
            </Text>
            {editing ? (
              <View
                className={`rounded-full px-2 py-0.5 ${
                  (REPORT_STATUS[editing.status] || REPORT_STATUS.open).badge
                }`}
              >
                <Text
                  className={`text-[9px] font-bold tracking-wide ${
                    (REPORT_STATUS[editing.status] || REPORT_STATUS.open).text
                  }`}
                >
                  {(REPORT_STATUS[editing.status] || REPORT_STATUS.open).label}
                </Text>
              </View>
            ) : null}
          </View>

          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            className="flex-1"
          >
            <ScrollView
              className="px-4"
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerClassName="pb-10"
            >
              {confirmDelete || confirmReturn ? (
                <View className="mt-4 rounded-2xl border border-destructive/30 bg-destructive/10 p-4">
                  <Text className="text-[13px] font-semibold text-destructive">
                    {confirmDelete
                      ? "Delete this report permanently?"
                      : "Mark this item as returned?"}
                  </Text>
                  <Text className="mt-1 text-[12px] leading-5 text-destructive/80">
                    {confirmDelete
                      ? "This also removes its claims and saved copies. This cannot be undone."
                      : "The report will show as returned and any pending claims will be closed."}
                  </Text>
                  <View className="mt-3 flex-row gap-2">
                    <Pressable
                      onPress={() => {
                        setConfirmDelete(false);
                        setConfirmReturn(false);
                      }}
                      className="h-10 flex-1 items-center justify-center rounded-xl border border-border bg-card"
                    >
                      <Text className="text-[12px] font-semibold text-foreground">
                        Cancel
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={confirmDelete ? deleteReport : markReturned}
                      disabled={savingEdit}
                      className={`h-10 flex-1 items-center justify-center rounded-xl ${
                        confirmDelete ? "bg-destructive" : "bg-primary"
                      } ${savingEdit ? "opacity-60" : "active:opacity-90"}`}
                    >
                      {savingEdit ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text className="text-[12px] font-semibold text-white">
                          {confirmDelete ? "Delete report" : "Mark returned"}
                        </Text>
                      )}
                    </Pressable>
                  </View>
                </View>
              ) : null}

              <View className="mt-4 rounded-2xl border border-border bg-card p-4">
                <Text className="text-[11px] font-semibold tracking-widest text-muted-foreground">
                  ITEM TITLE
                </Text>
                <TextInput
                  value={editForm.title}
                  onChangeText={(value) =>
                    setEditForm((current) => ({ ...current, title: value }))
                  }
                  placeholder="e.g. Navy blue backpack"
                  placeholderTextColor="#8A938C"
                  className="mt-2 h-12 rounded-xl border border-input bg-background px-4 text-sm text-foreground"
                />

                <Text className="mt-4 text-[11px] font-semibold tracking-widest text-muted-foreground">
                  DESCRIPTION
                </Text>
                <TextInput
                  value={editForm.description}
                  onChangeText={(value) =>
                    setEditForm((current) => ({
                      ...current,
                      description: value,
                    }))
                  }
                  placeholder="Identifying marks, contents, and details"
                  placeholderTextColor="#8A938C"
                  multiline
                  className="mt-2 h-24 rounded-xl border border-input bg-background px-4 py-3 text-sm text-foreground"
                />

                <Text className="mt-4 text-[11px] font-semibold tracking-widest text-muted-foreground">
                  TYPE
                </Text>
                <View className="mt-2 flex-row gap-2">
                  {[
                    { key: "lost", label: "Lost" },
                    { key: "found", label: "Found" },
                  ].map((option) => {
                    const active = editForm.type === option.key;
                    return (
                      <Pressable
                        key={option.key}
                        onPress={() =>
                          setEditForm((current) => ({
                            ...current,
                            type: option.key,
                          }))
                        }
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        className={`h-11 flex-1 items-center justify-center rounded-xl border ${
                          active
                            ? "border-primary bg-primary/10"
                            : "border-border bg-background"
                        }`}
                      >
                        <Text
                          className={`text-[13px] font-semibold ${
                            active ? "text-primary" : "text-muted-foreground"
                          }`}
                        >
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {categoryOptions.length > 0 ? (
                  <>
                    <Text className="mt-4 text-[11px] font-semibold tracking-widest text-muted-foreground">
                      CATEGORY
                    </Text>
                    <View className="mt-2 flex-row flex-wrap gap-2">
                      {categoryOptions.map((option) => {
                        const active = editForm.category === option.label;
                        return (
                          <Pressable
                            key={option.id}
                            onPress={() =>
                              setEditForm((current) => ({
                                ...current,
                                category: option.label,
                              }))
                            }
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            className={`rounded-full border px-3 py-1.5 ${
                              active
                                ? "border-primary bg-primary/10"
                                : "border-border bg-background"
                            }`}
                          >
                            <Text
                              className={`text-[12px] font-semibold ${
                                active ? "text-primary" : "text-muted-foreground"
                              }`}
                            >
                              {option.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                ) : null}

                <View className="mt-4">
                  <DateField
                    label="When did it happen?"
                    value={editForm.occurred}
                    onChange={(value) =>
                      setEditForm((current) => ({ ...current, occurred: value }))
                    }
                  />
                </View>
              </View>

              {editError ? (
                <View className="mt-3 flex-row items-center rounded-xl bg-destructive/10 px-3 py-2.5">
                  <Ionicons name="alert-circle" size={16} color="#B42318" />
                  <Text className="ml-2 flex-1 text-[12px] text-destructive">
                    {editError}
                  </Text>
                </View>
              ) : null}

              <Pressable
                onPress={saveEdit}
                disabled={savingEdit}
                accessibilityRole="button"
                className={`mt-4 h-12 flex-row items-center justify-center rounded-2xl bg-primary ${
                  savingEdit ? "opacity-60" : "active:opacity-90"
                }`}
              >
                {savingEdit ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={17} color="#FFFFFF" />
                    <Text className="ml-2 text-sm font-semibold text-primary-foreground">
                      Save changes
                    </Text>
                  </>
                )}
              </Pressable>

              <View className="mt-2 flex-row gap-2">
                {editing &&
                editing.status !== "returned" &&
                editing.status !== "closed" ? (
                  <Pressable
                    onPress={() => {
                      setConfirmDelete(false);
                      setConfirmReturn(true);
                    }}
                    accessibilityRole="button"
                    className="h-11 flex-1 flex-row items-center justify-center rounded-2xl border border-border bg-card"
                  >
                    <Ionicons
                      name="checkmark-done-outline"
                      size={16}
                      color="#14614A"
                    />
                    <Text className="ml-1.5 text-[12px] font-semibold text-foreground">
                      Mark returned
                    </Text>
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={() => {
                    setConfirmReturn(false);
                    setConfirmDelete(true);
                  }}
                  accessibilityRole="button"
                  className="h-11 flex-1 flex-row items-center justify-center rounded-2xl border border-destructive/30 bg-card"
                >
                  <Ionicons name="trash-outline" size={16} color="#B42318" />
                  <Text className="ml-1.5 text-[12px] font-semibold text-destructive">
                    Delete
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
