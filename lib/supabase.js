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

// Graceful fallback: if env vars are missing, create a mock client so the app
// doesn't crash on launch (e.g., fresh clones, preview builds). Features
// requiring Supabase will be disabled but the UI remains usable.
let supabaseConfigError = null;
let supabaseClient;

if (!supabaseUrl || !supabaseKey) {
  supabaseConfigError = new Error(
    "Missing Supabase env vars. Add EXPO_PUBLIC_SUPABASE_URL and " +
      "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env or EAS secrets."
  );
  console.warn("[Supabase] Config missing — running in demo mode:", supabaseConfigError.message);

  // Minimal mock client that throws on any auth/db call, allowing UI to render
  supabaseClient = {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null }, error: supabaseConfigError }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signInWithPassword: () => Promise.resolve({ data: null, error: supabaseConfigError }),
      signUp: () => Promise.resolve({ data: null, error: supabaseConfigError }),
      signOut: () => Promise.resolve({ error: supabaseConfigError }),
      resetPasswordForEmail: () => Promise.resolve({ data: null, error: supabaseConfigError }),
      startAutoRefresh: () => {},
      stopAutoRefresh: () => {},
    },
    from: () => ({
      select: () => Promise.resolve({ data: [], error: supabaseConfigError }),
      insert: () => Promise.resolve({ data: null, error: supabaseConfigError }),
      update: () => Promise.resolve({ data: null, error: supabaseConfigError }),
      delete: () => Promise.resolve({ data: null, error: supabaseConfigError }),
      eq: function() { return this; },
      neq: function() { return this; },
      order: function() { return this; },
      limit: function() { return this; },
      single: function() { return this; },
    }),
    storage: {
      from: () => ({
        upload: () => Promise.resolve({ data: null, error: supabaseConfigError }),
        getPublicUrl: () => ({ data: { publicUrl: '' } }),
      }),
    },
  };
} else {
  supabaseClient = createClient(supabaseUrl, supabaseKey, {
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
        supabaseClient.auth.startAutoRefresh();
      } else {
        supabaseClient.auth.stopAutoRefresh();
      }
    });
  }
}

export const supabase = supabaseClient;