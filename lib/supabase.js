// Single Supabase client for the whole app.
// The session is stored in AsyncStorage, so a signed-in student stays signed in
// after closing and reopening the app.
import "react-native-url-polyfill/auto";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Supabase's `detectSessionInUrl` consumes the recovery tokens from the URL
// before React mounts, so the `PASSWORD_RECOVERY` event can be missed. Capture
// the hint here, before `createClient` runs, so the app still knows a reset
// link opened it.
export const initialRecoveryHint =
  Platform.OS === "web" &&
  typeof window !== "undefined" &&
  /(?:[#&?])type=recovery/.test(window.location.hash + window.location.search);

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "Missing Supabase env vars. Add EXPO_PUBLIC_SUPABASE_URL and " +
      "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env, then restart with " +
      "`npx expo start -c`.",
  );
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === "web",
  },
});

// Refresh the token while the app is in the foreground, pause it in background.
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
