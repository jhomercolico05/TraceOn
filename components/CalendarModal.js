import React, { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

// Tap-to-open calendar used by DateField. Dates stay as YYYY-MM-DD strings so
// the existing form state and dateInputToIso() keep working unchanged.

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function parseDateInput(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || "").trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day, 12, 0, 0, 0);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function toDateInput(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function formatDateInput(value) {
  const date = parseDateInput(value);
  if (!date) return "";
  return `${WEEKDAYS_SHORT[date.getDay()]}, ${
    MONTHS[date.getMonth()]
  } ${date.getDate()}, ${date.getFullYear()}`;
}

function monthStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1, 12, 0, 0, 0);
}

function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export default function CalendarModal({ visible, value, onSelect, onClose }) {
  const selected = parseDateInput(value);
  const today = new Date();
  const [viewDate, setViewDate] = useState(() =>
    monthStart(selected || new Date()),
  );

  // Re-centre the calendar on the selected month whenever the sheet opens or
  // the value changes. Adjusting state during render (instead of an effect)
  // avoids a wasted render pass; React restarts the render immediately.
  const [syncedTo, setSyncedTo] = useState({ visible, value });
  if (syncedTo.visible !== visible || syncedTo.value !== value) {
    setSyncedTo({ visible, value });
    if (visible) {
      setViewDate(monthStart(parseDateInput(value) || new Date()));
    }
  }

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const cells = [];
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View className="flex-1 items-center justify-center px-4">
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close calendar"
          className="absolute inset-0 bg-black/40"
        />

        <View className="w-full max-w-[360px] rounded-3xl border border-border bg-card p-4 shadow-xl">
          <View className="mb-3 flex-row items-center justify-between">
            <Pressable
              onPress={() => setViewDate(new Date(year, month - 1, 1, 12))}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              className="h-9 w-9 items-center justify-center rounded-full bg-muted active:opacity-80"
            >
              <Ionicons name="chevron-back" size={18} color="#14614A" />
            </Pressable>

            <Text className="text-[15px] font-bold text-foreground">
              {MONTHS[month]} {year}
            </Text>

            <Pressable
              onPress={() => setViewDate(new Date(year, month + 1, 1, 12))}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              className="h-9 w-9 items-center justify-center rounded-full bg-muted active:opacity-80"
            >
              <Ionicons name="chevron-forward" size={18} color="#14614A" />
            </Pressable>
          </View>

          <View className="mb-1 flex-row">
            {WEEKDAY_LABELS.map((label) => (
              <Text
                key={label}
                className="flex-1 text-center text-[11px] font-semibold text-muted-foreground"
              >
                {label}
              </Text>
            ))}
          </View>

          {weeks.map((week, weekIndex) => (
            <View key={weekIndex} className="flex-row">
              {week.map((day, dayIndex) => {
                if (!day) {
                  return (
                    <View key={dayIndex} className="h-10 flex-1" />
                  );
                }

                const date = new Date(year, month, day, 12);
                const isSelected = selected ? sameDay(selected, date) : false;
                const isToday = sameDay(today, date);

                return (
                  <Pressable
                    key={dayIndex}
                    onPress={() => onSelect(toDateInput(date))}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${MONTHS[month]} ${day}, ${year}`}
                    className="h-10 flex-1 items-center justify-center"
                  >
                    <View
                      className={`h-9 w-9 items-center justify-center rounded-full ${
                        isSelected
                          ? "bg-primary"
                          : isToday
                            ? "border border-primary"
                            : ""
                      }`}
                    >
                      <Text
                        className={`text-[13px] ${
                          isSelected
                            ? "font-bold text-primary-foreground"
                            : isToday
                              ? "font-bold text-primary"
                              : "font-medium text-foreground"
                        }`}
                      >
                        {day}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}

          <View className="mt-3 flex-row items-center justify-between border-t border-border pt-3">
            <Pressable
              onPress={() => onSelect("")}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear date"
            >
              <Text className="px-1 py-1 text-[13px] font-semibold text-destructive">
                Clear
              </Text>
            </Pressable>

            <Pressable
              onPress={() => onSelect(toDateInput(new Date()))}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Use today's date"
            >
              <Text className="px-1 py-1 text-[13px] font-semibold text-primary">
                Today
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
