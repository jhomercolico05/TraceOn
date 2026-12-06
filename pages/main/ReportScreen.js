import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";

import CampusMap from "../../components/CampusMap";
import DateField, {
  dateInputToIso,
} from "../../components/DateField";
import { BUILDINGS, CAMPUS } from "../../data/campusMap";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../context/AuthProvider";

const CATEGORIES = [
  { label: "Electronics", icon: "phone-portrait-outline" },
  { label: "IDs & Cards", icon: "card-outline" },
  { label: "Wallets", icon: "wallet-outline" },
  { label: "Bags", icon: "bag-handle-outline" },
  { label: "Books", icon: "book-outline" },
  { label: "Others", icon: "cube-outline" },
];

const IS_MOCK = String(process.env.EXPO_PUBLIC_SUPABASE_URL || "").includes(
  "placeholder",
);

export default function ReportScreen({ navigation }) {
  const { session } = useAuth();
  const [kind, setKind] = useState("lost");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [occurred, setOccurred] = useState("");
  const [category, setCategory] = useState("Electronics");
  const [photo, setPhoto] = useState(null);
  const [pin, setPin] = useState(null);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [error, setError] = useState("");
  const [postedReport, setPostedReport] = useState(null);
  const [successPin, setSuccessPin] = useState(null);
  const [successMapSize, setSuccessMapSize] = useState({ width: 0, height: 0 });
  const [successCardSize, setSuccessCardSize] = useState({
    width: 0,
    height: 0,
  });
  const [submitting, setSubmitting] = useState(false);
  const [categories, setCategories] = useState([]);

  // Category ids live in the database; fall back to the local labels if the
  // lookup has not loaded yet.
  useEffect(() => {
    let active = true;
    supabase
      .from("categories")
      .select("id, slug, label")
      .order("id")
      .then(({ data }) => {
        if (active && data) setCategories(data);
      });
    return () => {
      active = false;
    };
  }, []);

  const accent = kind === "lost" ? "#B42318" : "#14614A";

  async function pickPhoto() {
    try {
      if (Platform.OS !== "web") {
        const permission =
          await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          setError("Allow photo access to attach a picture.");
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
      });

      if (!result.canceled && result.assets?.[0]?.uri) {
        setPhoto(result.assets[0].uri);
        setError("");
      }
    } catch (err) {
      setError("Could not open the photo picker.");
    }
  }

  async function uploadPhoto(uri) {
    if (!uri || IS_MOCK) return null;

    try {
      // ArrayBuffer works on both native and web, unlike Blob on React Native.
      const response = await fetch(uri);
      const buffer = await response.arrayBuffer();
      const mime = response.headers?.get?.("content-type") || "";
      const fromUri = /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(uri)?.[1];
      const extension = (
        fromUri ||
        (mime.includes("png")
          ? "png"
          : mime.includes("webp")
            ? "webp"
            : "jpg")
      )
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      const contentType =
        mime.startsWith("image/") ? mime : `image/${extension === "jpg" ? "jpeg" : extension}`;
      const path = `${session.user.id}/${Date.now()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("report-photos")
        .upload(path, buffer, {
          contentType,
          upsert: false,
        });

      if (uploadError) return null;

      const { data } = supabase.storage.from("report-photos").getPublicUrl(path);
      return data?.publicUrl ?? null;
    } catch (err) {
      return null;
    }
  }

  async function submit() {
    if (submitting) return;

    if (!title.trim()) {
      setError("Give the item a short name so people can recognise it.");
      return;
    }

    const titleTrimmed = title.trim();
    if (titleTrimmed.length < 3) {
      setError("Title must be at least 3 characters long");
      return;
    }
    if (titleTrimmed.length > 120) {
      setError("Title must be at most 120 characters long");
      return;
    }

    const hasValidPin =
      pin != null && !isNaN(pin.lat) && !isNaN(pin.lng);

    if (!hasValidPin) {
      setError("Tap the campus map to drop a pin where it was lost or found.");
      return;
    }

    const occurredIso = occurred.trim() ? dateInputToIso(occurred) : null;
    if (occurred.trim() && !occurredIso) {
      setError("Enter the date as YYYY-MM-DD, or tap Today.");
      return;
    }

    if (!session?.user?.id) {
      setError("Your session expired. Please sign in again.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const categoryRow = categories.find((row) => row.label === category);
      const photoUrl = await uploadPhoto(photo);

      const payload = {
        reporter_id: session.user.id,
        type: kind,
        title: titleTrimmed,
        description: description.trim(),
        category_id: categoryRow?.id ?? null,
        lat: Number(pin.lat),
        lon: Number(pin.lng),
      };

      if (occurredIso) payload.occurred_at = occurredIso;

      if (photoUrl) payload.photo_url = photoUrl;

      let { data: inserted, error: insertError } = await supabase
        .from("reports")
        .insert(payload)
        .select()
        .single();

      // Older databases may not have the photo_url column yet; keep the report
      // and drop only the photo instead of losing the whole submission.
      if (insertError && photoUrl) {
        const { photo_url, ...withoutPhoto } = payload;
        const retry = await supabase
          .from("reports")
          .insert(withoutPhoto)
          .select()
          .single();
        inserted = retry.data;
        insertError = retry.error;
      }

      if (insertError && !IS_MOCK) throw insertError;

      setSuccessPin(null);
      setPostedReport({
        ...(inserted || {}),
        id: inserted?.id || `offline-${Date.now()}`,
        title: titleTrimmed,
        description: description.trim(),
        type: kind,
        status: inserted?.status || "open",
        category: categoryRow?.label || category,
        lat: Number(pin.lat),
        lon: Number(pin.lng),
        photo_url: inserted?.photo_url || photoUrl,
        created_at: inserted?.created_at || new Date().toISOString(),
        occurred_at: inserted?.occurred_at || occurredIso,
      });
    } catch (err) {
      setError(err.message || "Could not post the report. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    setTitle("");
    setDescription("");
    setOccurred("");
    setCategory("Electronics");
    setPhoto(null);
    setPin(null);
    setError("");
    setSuccessPin(null);
    setPostedReport(null);
  }

  const successPos = postedReport && successPin
    ? (() => {
        const mapW = successMapSize.width || 0;
        const mapH = successMapSize.height || 0;
        const w = successCardSize.width || 280;
        const h = successCardSize.height || 150;
        const pad = 10;
        const gap = 18;

        let left = successPin.x - w / 2;
        left = Math.max(pad, Math.min(left, mapW - w - pad));

        let top = successPin.y - h - gap;
        if (top < pad) top = successPin.y + gap;
        top = Math.max(pad, Math.min(top, mapH - h - pad));

        return { left, top };
      })()
    : null;

  if (postedReport) {
    return (
      <SafeAreaView className="flex-1 bg-background">
        <View className="flex-row items-center px-4 py-3">
          <Pressable
            onPress={() => navigation?.navigate("Home")}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close"
            className="h-9 w-9 items-center justify-center rounded-full border border-border bg-card"
          >
            <Ionicons name="close" size={18} color="#0E4A38" />
          </Pressable>
          <View className="ml-3 flex-1">
            <Text className="text-[11px] font-semibold tracking-widest text-primary">
              REPORT POSTED
            </Text>
            <Text className="text-lg font-bold text-foreground">
              Pinned on the campus map
            </Text>
          </View>
        </View>

        <View
          className="mx-4 mb-4 overflow-hidden rounded-3xl border border-border"
          style={{ flex: 1 }}
          onLayout={(e) =>
            setSuccessMapSize({
              width: e.nativeEvent.layout.width,
              height: e.nativeEvent.layout.height,
            })
          }
        >
          <CampusMap
            campus={CAMPUS}
            buildings={BUILDINGS}
            items={[postedReport]}
            selectedId={postedReport.id}
            focusId={postedReport.id}
            onSelect={(_id, coords) => {
              if (coords) setSuccessPin(coords);
            }}
          />

          <View
            pointerEvents="box-none"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
            }}
          >
            <View
              style={[
                successPos
                  ? {
                      position: "absolute",
                      left: successPos.left,
                      top: successPos.top,
                    }
                  : { position: "absolute", left: 16, right: 16, bottom: 18 },
                { alignItems: "center" },
              ]}
              pointerEvents="box-none"
            >
              <View
                className="rounded-2xl border border-border bg-card p-3"
                style={{ width: 280 }}
                onLayout={(e) =>
                  setSuccessCardSize({
                    width: e.nativeEvent.layout.width,
                    height: e.nativeEvent.layout.height,
                  })
                }
              >
                <View className="flex-row items-center">
                  <View className="h-9 w-9 items-center justify-center rounded-full bg-primary/10">
                    <Ionicons
                      name="checkmark-circle"
                      size={22}
                      color="#14614A"
                    />
                  </View>
                  <View className="ml-2 flex-1">
                    <Text className="text-sm font-bold text-foreground">
                      Report posted
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="text-[11px] text-muted-foreground"
                    >
                      {postedReport.title}
                    </Text>
                  </View>
                </View>

                <Text className="mt-2 text-[11px] leading-4 text-muted-foreground">
                  It is now live on the community wall. We will notify you when
                  someone claims it.
                </Text>

                <View className="mt-3 flex-row gap-2">
                  <Pressable
                    onPress={() => navigation?.navigate("Map")}
                    accessibilityRole="button"
                    className="h-9 flex-1 flex-row items-center justify-center rounded-xl bg-primary"
                  >
                    <Ionicons name="map-outline" size={14} color="#FFFFFF" />
                    <Text className="ml-1.5 text-[12px] font-semibold text-primary-foreground">
                      View map
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={reset}
                    accessibilityRole="button"
                    className="h-9 flex-1 items-center justify-center rounded-xl border border-border bg-card"
                  >
                    <Text className="text-[12px] font-semibold text-foreground">
                      Report another
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-[#F7F3EA]">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          className="px-4"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 28 }}
        >
          <View className="mt-3 flex-row items-center gap-3">
            <Pressable
              onPress={() => {
                if (navigation?.canGoBack?.()) navigation.goBack();
                else navigation?.navigate("Home");
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              className="h-10 w-10 items-center justify-center rounded-full border border-border bg-card"
            >
              <Ionicons name="chevron-back" size={20} color="#0E4A38" />
            </Pressable>
            <View className="flex-1">
              <Text className="text-[11px] font-semibold tracking-widest text-primary">
                NEW REPORT
              </Text>
              <Text className="mt-1 text-[25px] font-bold text-gray-900">
                Report an item
              </Text>
            </View>
          </View>

          {/* Form Card */}
          <View className="mt-5 rounded-2xl border border-[#E4E6D8] bg-white p-4">
            {/* Lost / Found toggle */}
            <View className="mb-4 flex-row gap-2">
              <Pressable
                onPress={() => setKind("lost")}
                accessibilityRole="button"
                accessibilityState={{ selected: kind === "lost" }}
                className={`h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl border ${
                  kind === "lost"
                    ? "border-[#B42318] bg-[#FBEAE8]"
                    : "border-gray-200 bg-white"
                }`}
              >
                <Ionicons
                  name="alert-circle-outline"
                  size={17}
                  color={kind === "lost" ? "#B42318" : "#9CA3AF"}
                />
                <Text
                  className={`text-[14px] font-semibold ${
                    kind === "lost" ? "text-[#B42318]" : "text-gray-500"
                  }`}
                >
                  Lost
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setKind("found")}
                accessibilityRole="button"
                accessibilityState={{ selected: kind === "found" }}
                className={`h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl border ${
                  kind === "found"
                    ? "border-[#14614A] bg-[#E7F0EA]"
                    : "border-gray-200 bg-white"
                }`}
              >
                <Ionicons
                  name="checkmark-circle-outline"
                  size={17}
                  color={kind === "found" ? "#14614A" : "#9CA3AF"}
                />
                <Text
                  className={`text-[14px] font-semibold ${
                    kind === "found" ? "text-[#14614A]" : "text-gray-500"
                  }`}
                >
                  Found
                </Text>
              </Pressable>
            </View>

            {/* Title */}
            <View className="mb-3">
              <Text className="mb-1.5 text-[13px] font-medium text-gray-800">
                Item title
              </Text>
              <TextInput
                placeholder="e.g. Navy blue Jansport backpack"
                placeholderTextColor="#9CA3AF"
                className="h-14 rounded-xl border border-[#E4E6D8] bg-[#FBFBF6] px-4 text-[15px] font-medium text-gray-900"
                value={title}
                onChangeText={setTitle}
              />
            </View>

            {/* Description */}
            <View className="mb-3">
              <Text className="mb-1.5 text-[13px] font-medium text-gray-800">
                Description
              </Text>
              <TextInput
                placeholder="Any identifying marks, contents, or details only the owner would know?"
                placeholderTextColor="#9CA3AF"
                className="h-28 rounded-xl border border-[#E4E6D8] bg-[#FBFBF6] px-4 py-3 text-[15px] font-medium text-gray-900"
                value={description}
                onChangeText={setDescription}
                multiline
              />
            </View>

            <DateField
              label="When did it happen?"
              value={occurred}
              onChange={setOccurred}
              hint="Optional. Pick the day you lost or found it."
            />

            {/* Photo */}
            <Text className="mb-1.5 text-[13px] font-medium text-gray-800">
              Photo
            </Text>
            {photo ? (
              <View className="mb-3 overflow-hidden rounded-xl border border-[#E4E6D8]">
                <Image
                  source={{ uri: photo }}
                  style={{ width: "100%", height: 170 }}
                  resizeMode="cover"
                />
                <Pressable
                  onPress={() => setPhoto(null)}
                  className="absolute right-2 top-2 h-8 w-8 items-center justify-center rounded-full bg-black/55"
                >
                  <Ionicons name="close" size={16} color="#fff" />
                </Pressable>
              </View>
            ) : (
              <Pressable
                onPress={pickPhoto}
                className="mb-3 h-24 items-center justify-center rounded-xl border border-dashed border-gray-300 bg-[#FBFBF6]"
              >
                <Ionicons name="camera-outline" size={24} color="#6B7280" />
                <Text className="mt-1 text-[12px] font-medium text-gray-500">
                  Add a photo of the item
                </Text>
              </Pressable>
            )}

            {/* Category */}
            <Text className="mb-1.5 text-[13px] font-medium text-gray-800">
              Category
            </Text>
            <View className="mb-3 flex-row flex-wrap gap-2">
              {CATEGORIES.map((option) => {
                const active = option.label === category;
                return (
                  <Pressable
                    key={option.label}
                    onPress={() => setCategory(option.label)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    className={`flex-row items-center gap-1.5 rounded-full border px-3 py-2 ${
                      active
                        ? "border-[#14614A] bg-[#E7F0EA]"
                        : "border-[#E4E6D8] bg-white"
                    }`}
                  >
                    <Ionicons
                      name={option.icon}
                      size={13}
                      color={active ? "#14614A" : "#9CA3AF"}
                    />
                    <Text
                      className={`text-[12px] font-semibold ${
                        active ? "text-[#14614A]" : "text-gray-500"
                      }`}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Campus Map with pin dropping */}
            <View className="mb-2 flex-row items-center justify-between">
              <Text className="text-[13px] font-medium text-gray-800">
                Location
              </Text>
              <Pressable
                onPress={() => setMapExpanded(true)}
                accessibilityRole="button"
                accessibilityLabel="Open larger map to drop a pin"
                className="flex-row items-center gap-1 rounded-full border border-[#E4E6D8] bg-white px-2.5 py-1 active:opacity-80"
              >
                <Ionicons name="expand-outline" size={13} color="#14614A" />
                <Text className="text-[11px] font-semibold text-[#14614A]">
                  Expand map
                </Text>
              </Pressable>
            </View>
            <Text className="mb-2 text-[11px] text-gray-400">
              Tap the map to drop a pin
            </Text>
            <View className="overflow-hidden rounded-xl border border-[#E4E6D8]" style={{ height: 220 }}>
              <CampusMap
                campus={CAMPUS}
                buildings={BUILDINGS}
                items={[]}
                pickMode
                pin={pin}
                onPick={({ lat, lng }) =>
                  setPin({ lat: Number(lat), lng: Number(lng) })
                }
              />
            </View>

            {/* Pin status */}
            {pin != null &&
            typeof pin.lat === "number" &&
            typeof pin.lng === "number" ? (
              <View
                className="mb-3 mt-2 flex-row items-center gap-2 rounded-xl border p-3"
                style={{ backgroundColor: "#E7F0EA", borderColor: accent }}
              >
                <Ionicons name="location-outline" size={18} color={accent} />
                <Text
                  className="flex-1 text-[12px] font-medium"
                  style={{ color: accent }}
                >
                  Pinned at {Number(pin.lat).toFixed(5)},{" "}
                  {Number(pin.lng).toFixed(5)}
                </Text>
                <Pressable onPress={() => setPin(null)}>
                  <Text className="text-[12px] font-semibold text-[#B42318]">
                    Clear
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View className="mb-1 mt-2 flex-row items-center gap-2 rounded-xl border border-dashed border-gray-300 bg-white px-4 py-3">
                <Ionicons name="pin-outline" size={16} color="#9CA3AF" />
                <Text className="text-[12px] font-medium text-gray-500">
                  No pin dropped yet
                </Text>
              </View>
            )}

            {error ? (
              <View className="mt-3 flex-row items-center rounded-xl bg-red-50 px-3 py-2.5">
                <Ionicons name="alert-circle" size={16} color="#B42318" />
                <Text className="ml-2 flex-1 text-[12px] text-red-700">
                  {error}
                </Text>
              </View>
            ) : null}

            {/* Submit */}
            <Pressable
              onPress={submit}
              disabled={submitting}
              accessibilityRole="button"
              className={`mt-5 h-14 flex-row items-center justify-center rounded-2xl bg-primary ${
                submitting ? "opacity-60" : "active:opacity-90"
              }`}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Text className="text-[16px] font-semibold text-white">
                    Post {kind === "lost" ? "lost" : "found"} report
                  </Text>
                  <Ionicons
                    name="arrow-forward"
                    size={18}
                    color="#fff"
                    style={{ marginLeft: 6 }}
                  />
                </>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={mapExpanded}
        animationType="slide"
        onRequestClose={() => setMapExpanded(false)}
      >
        <SafeAreaView className="flex-1 bg-[#F7F3EA]">
          <View className="flex-row items-start justify-between px-4 pb-3 pt-2">
            <View className="flex-1 pr-3">
              <Text className="text-[10px] font-bold tracking-[1.4px] text-primary">
                DROP A PIN
              </Text>
              <Text className="mt-0.5 text-[24px] font-bold tracking-tight text-foreground">
                Pin the exact spot
              </Text>
              <Text className="mt-1 text-[12px] leading-4 text-muted-foreground">
                Tap anywhere on the map to move the pin.
              </Text>
            </View>
            <Pressable
              onPress={() => setMapExpanded(false)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close larger map"
              className="h-10 w-10 items-center justify-center rounded-full border border-border bg-card"
            >
              <Ionicons name="close" size={20} color="#0E4A38" />
            </Pressable>
          </View>

          <View className="mx-4 flex-1 overflow-hidden rounded-2xl border border-[#E4E6D8]">
            <CampusMap
              campus={CAMPUS}
              buildings={BUILDINGS}
              items={[]}
              pickMode
              pin={pin}
              onPick={({ lat, lng }) =>
                setPin({ lat: Number(lat), lng: Number(lng) })
              }
            />
          </View>

          <View className="px-4 pb-3 pt-3">
            {pin != null &&
            typeof pin.lat === "number" &&
            typeof pin.lng === "number" ? (
              <View
                className="flex-row items-center gap-2 rounded-xl border p-3"
                style={{ backgroundColor: "#E7F0EA", borderColor: accent }}
              >
                <Ionicons name="location-outline" size={18} color={accent} />
                <Text
                  className="flex-1 text-[12px] font-medium"
                  style={{ color: accent }}
                >
                  Pinned at {Number(pin.lat).toFixed(5)},{" "}
                  {Number(pin.lng).toFixed(5)}
                </Text>
              </View>
            ) : (
              <View className="flex-row items-center gap-2 rounded-xl border border-dashed border-gray-300 bg-white px-4 py-3">
                <Ionicons name="pin-outline" size={16} color="#9CA3AF" />
                <Text className="text-[12px] font-medium text-gray-500">
                  Tap the map to drop a pin
                </Text>
              </View>
            )}

            <View className="mt-3 flex-row gap-2">
              {pin ? (
                <Pressable
                  onPress={() => setPin(null)}
                  accessibilityRole="button"
                  accessibilityLabel="Clear pin"
                  className="h-12 flex-1 items-center justify-center rounded-xl border border-[#E4E6D8] bg-white active:opacity-80"
                >
                  <Text className="text-[13px] font-semibold text-[#B42318]">
                    Clear
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setMapExpanded(false)}
                disabled={!pin}
                accessibilityRole="button"
                accessibilityLabel="Use this pin"
                style={{ flex: 2 }}
                className={`h-12 flex-row items-center justify-center rounded-xl bg-primary ${
                  pin ? "active:opacity-90" : "opacity-50"
                }`}
              >
                <Ionicons name="checkmark-circle" size={17} color="#fff" />
                <Text className="ml-1.5 text-[14px] font-semibold text-white">
                  Use this pin
                </Text>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
