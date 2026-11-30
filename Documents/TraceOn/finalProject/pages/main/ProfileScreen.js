import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { useAuth } from "../../context/AuthProvider";
import { supabase } from "../../lib/supabase";

const MENU = [
  { key: "reports", label: "My reports", icon: "list-outline", hint: "" },
  { key: "saved", label: "Saved items", icon: "bookmark-outline", hint: "" },
  {
    key: "notifications",
    label: "Notifications",
    icon: "notifications-outline",
    hint: "On",
  },
  { key: "privacy", label: "Privacy & safety", icon: "shield-checkmark-outline" },
  { key: "help", label: "Help center", icon: "help-circle-outline" },
];

export default function ProfileScreen({ navigation }) {
  const { session, profile, signOut } = useAuth();
  const [counts, setCounts] = useState({ reports: 0, returned: 0 });

  const userId = session?.user?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;

    supabase
      .from("reports")
      .select("id, status")
      .eq("reporter_id", userId)
      .then(({ data }) => {
        if (!active || !data) return;
        setCounts({
          reports: data.length,
          returned: data.filter((row) => row.status === "returned").length,
        });
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const name = profile?.full_name || "Student";
  const email = profile?.email || session?.user?.email || "";
  const program = profile?.program || "CvSU Main Campus";
  const initial = name.trim().charAt(0).toUpperCase() || "S";
  const menu = MENU.map((item) =>
    item.key === "reports"
      ? { ...item, hint: String(counts.reports) }
      : item,
  );

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="px-4"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 28 }}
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
            <View className="h-14 w-14 items-center justify-center rounded-full bg-primary-foreground/15">
              <Text className="text-[22px] font-bold text-primary-foreground">
                {initial}
              </Text>
            </View>
            <View className="ml-3 flex-1">
              <Text className="text-[18px] font-bold text-primary-foreground">
                {name}
              </Text>
              <Text className="mt-0.5 text-[12px] text-primary-foreground/70">
                {email}
              </Text>
            </View>
            <Pressable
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
        </View>

        {/* Menu */}
        <View className="mt-4 overflow-hidden rounded-2xl border border-border bg-card">
          {menu.map((item, index) => (
            <Pressable
              key={item.key}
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
              {item.hint ? (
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
          className="mt-4 h-12 flex-row items-center justify-center rounded-2xl border border-border bg-card"
        >
          <Ionicons name="log-out-outline" size={18} color="#B42318" />
          <Text className="ml-2 text-sm font-semibold text-destructive">
            Sign out
          </Text>
        </Pressable>

        <Text className="mt-4 text-center text-[11px] text-muted-foreground">
          TraceOn · CvSU Main Campus
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
