import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import CalendarModal, { formatDateInput } from "./CalendarModal";

// Small helpers shared by the report form and the edit sheet. Dates are kept
// as YYYY-MM-DD in the input and stored as an ISO timestamp at midday so the
// value does not jump a day across time zones.

export function todayInput() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

export function dateInputToIso(value) {
  const text = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;

  const [year, month, day] = text.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date.toISOString();
}

export function isoToDateInput(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export default function DateField({ label, value, onChange, hint }) {
  const [open, setOpen] = useState(false);
  const display = formatDateInput(value);

  return (
    <View className="mb-3">
      <View className="mb-1.5 flex-row items-center justify-between">
        <Text className="text-[13px] font-medium text-foreground">{label}</Text>
        <Pressable
          onPress={() => onChange(todayInput())}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Use today's date"
        >
          <Text className="text-[12px] font-semibold text-primary">Today</Text>
        </Pressable>
      </View>

      <View className="h-14 flex-row items-center rounded-xl border border-border bg-muted px-4">
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={
            value ? `Change date, currently ${display}` : "Select a date"
          }
          className="h-full flex-1 flex-row items-center active:opacity-80"
        >
          <Ionicons name="calendar-outline" size={18} color="#8A938C" />
          <Text
            className={`ml-3 flex-1 text-[15px] font-medium ${
              value ? "text-foreground" : "text-[#8A938C]"
            }`}
            numberOfLines={1}
          >
            {display || "Select a date"}
          </Text>
        </Pressable>

        {value ? (
          <Pressable
            onPress={() => onChange("")}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Clear date"
          >
            <Ionicons name="close-circle" size={18} color="#8A938C" />
          </Pressable>
        ) : (
          <Ionicons name="chevron-down" size={18} color="#8A938C" />
        )}
      </View>

      {hint ? (
        <Text className="mt-1 text-[11px] text-muted-foreground">{hint}</Text>
      ) : null}

      <CalendarModal
        visible={open}
        value={value}
        onClose={() => setOpen(false)}
        onSelect={(next) => {
          onChange(next);
          setOpen(false);
        }}
      />
    </View>
  );
}
