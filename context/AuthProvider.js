import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Platform } from "react-native";
import * as Linking from "expo-linking";

import { initialRecoveryHint, supabase } from "../lib/supabase";

const AuthContext = createContext(null);

// Where Supabase should send the student after they tap the recovery link.
// Web returns to the app origin; native apps need the custom scheme declared
// in app.json (`traceon://...`), which the OS routes back into the app.
function recoveryRedirectUrl() {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    return window.location.origin;
  }
  return Linking.createURL("reset-password");
}

// Recovery links put the tokens in the URL fragment (`#access_token=...`),
// while other flows use the query string. Pull params from both.
function parseAuthParams(url = "") {
  const [beforeHash = "", hash = ""] = url.split("#");
  const query = beforeHash.includes("?") ? beforeHash.split("?")[1] : "";
  const params = {};
  for (const chunk of [hash, query]) {
    new URLSearchParams(chunk).forEach((value, key) => {
      params[key] = value;
    });
  }
  return params;
}

// True only when the app is running without a real backend (local prototype).
const IS_MOCK = String(process.env.EXPO_PUBLIC_SUPABASE_URL || "").includes(
  "placeholder",
);

// Supabase messages are technical; map the common ones to something a student
// can act on.
function friendlyError(message = "") {
  const text = message.toLowerCase();

  if (text.includes("database error saving new user")) {
    return "TraceOn only accepts @cvsu.edu.ph email addresses.";
  }
  if (text.includes("already registered") || text.includes("already exists")) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (text.includes("invalid login credentials")) {
    return "Wrong email or password.";
  }
  if (text.includes("email not confirmed")) {
    return "Please confirm your email address before signing in.";
  }
  if (text.includes("password should be at least")) {
    return "Password must be at least 8 characters.";
  }
  if (text.includes("rate limit") || text.includes("too many")) {
    return "Too many attempts. Wait a minute and try again.";
  }
  return message || "Something went wrong. Please try again.";
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  // True while the student is following a "reset password" email link and has
  // not set a new password yet. Shell shows the reset screen while this is on.
  const [recovery, setRecovery] = useState(initialRecoveryHint);

  // Native deep links: React Native hands us the whole `traceon://...` URL and
  // does not auto-read the tokens the way the browser does, so we turn the
  // recovery tokens into a session ourselves.
  const linkingUrl = Linking.useLinkingURL();
  const handledLink = useRef(null);

  useEffect(() => {
    if (Platform.OS === "web") return; // web auto-detects via detectSessionInUrl
    if (!linkingUrl || handledLink.current === linkingUrl) return;
    handledLink.current = linkingUrl;

    const params = parseAuthParams(linkingUrl);
    const {
      access_token: accessToken,
      refresh_token: refreshToken,
      code,
      type,
    } = params;

    (async () => {
      try {
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (accessToken && refreshToken) {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) throw error;
        } else {
          return;
        }
        if (type === "recovery") setRecovery(true);
      } catch {
        // A stale or already-used link simply leaves the app on Welcome.
      } finally {
        Linking.clearInitialURL?.();
      }
    })();
  }, [linkingUrl]);

  // Restore the saved session on launch, then follow sign-in/sign-out events.
  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.warn("[AuthProvider] getSession error:", error.message);
      }
      setSession(data ? data.session ?? null : null);
      setLoading(false);
    }).catch((err) => {
      if (!active) return;
      console.warn("[AuthProvider] getSession threw:", err?.message);
      setSession(null);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, nextSession) => {
        if (event === "PASSWORD_RECOVERY") setRecovery(true);
        setSession(nextSession ?? null);
      },
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id;

  // Profile row is created by a database trigger on signup.
  // If it doesn't exist, create it automatically.
  useEffect(() => {
    if (!userId) {
      setProfile(null);
      return;
    }

    let active = true;

    async function ensureProfile() {
      // First try to fetch existing profile
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle(); // Use maybeSingle to avoid error if not found

      if (!active) return;
      if (error) {
        console.warn("[AuthProvider] ensureProfile fetch error:", error.message);
      }
      if (data) {
        setProfile(data);
        return;
      }

      // If profile doesn't exist, create it (with race condition handling)
      const { data: sessionData } = await supabase.auth.getSession();
      const userMeta = sessionData?.session?.user?.user_metadata || {};
      const email = sessionData?.session?.user?.email || "";

      const { data: newProfile, error: insertError } = await supabase
        .from("profiles")
        .upsert({
          id: userId,
          full_name: userMeta.full_name || email.split("@")[0] || "User",
          email: email,
          program: userMeta.program || null,
          role: "student",
        }, { onConflict: "id" }) // Handles concurrent inserts gracefully
        .select()
        .single();

      if (!active) return;
      if (insertError) {
        console.warn("[AuthProvider] ensureProfile upsert error:", insertError.message);
        return;
      }
      if (newProfile) {
        setProfile(newProfile);
      }
    }

    ensureProfile();

    return () => {
      active = false;
    };
  }, [userId]);

  const refreshProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      return;
    }
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single();
    if (data) setProfile(data);
  }, [userId]);

  const signIn = useCallback(async (email, password) => {
    const cleanEmail = email.trim().toLowerCase();

    // No backend configured (local prototype): accept the demo account.
    if (IS_MOCK) {
      const mockSession = {
        user: {
          id: "test-user-id-123",
          email: cleanEmail || "student@cvsu.edu.ph",
          user_metadata: { full_name: "Test Student", program: "BSIT 3-7" },
        },
      };
      setSession(mockSession);
      setProfile({
        id: "test-user-id-123",
        full_name: "Test Student",
        email: cleanEmail || "student@cvsu.edu.ph",
        program: "BSIT 3-7",
        role: "student",
        trust_score: 0,
      });
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) throw new Error(friendlyError(error.message));
  }, []);

  const signUp = useCallback(async ({ fullName, email, program, password }) => {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail.endsWith("@cvsu.edu.ph")) {
      throw new Error("Use your @cvsu.edu.ph email address.");
    }
    if (fullName.trim().length < 2) {
      throw new Error("Enter your full name.");
    }
    if (password.length < 8) {
      throw new Error("Password must be at least 8 characters.");
    }

    if (IS_MOCK) {
      const mockSession = {
        user: {
          id: "test-user-" + Date.now(),
          email: cleanEmail,
          user_metadata: { full_name: fullName.trim(), program: program.trim() || null },
        },
      };
      setSession(mockSession);
      setProfile({
        id: mockSession.user.id,
        full_name: fullName.trim(),
        email: cleanEmail,
        program: program.trim() || null,
        role: "student",
      });
      return { needsConfirmation: false };
    }

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          program: program.trim() || null,
        },
      },
    });

    if (error) throw new Error(friendlyError(error.message));

    // With email confirmation disabled Supabase signs the user in right away.
    // If it is enabled, data.session is null and the app waits for a click.
    const sessionExists = data && data.session ? true : false;
    return { needsConfirmation: !sessionExists };
  }, []);

  const signOut = useCallback(async () => {
    if (IS_MOCK) {
      setSession(null);
      setProfile(null);
      return;
    }
    await supabase.auth.signOut();
  }, []);

  // Step 1 of a reset: send the recovery email.
  const requestPasswordReset = useCallback(async (email) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) throw new Error("Enter your CvSU email address.");

    if (IS_MOCK) return;

    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: recoveryRedirectUrl(),
    });
    if (error) throw new Error(friendlyError(error.message));
  }, []);

  // Step 2: the recovery link signed them in, now set the new password.
  const updatePassword = useCallback(async (password) => {
    if (password.length < 8) {
      throw new Error("Password must be at least 8 characters.");
    }

    if (IS_MOCK) {
      setRecovery(false);
      return;
    }

    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new Error(friendlyError(error.message));
  }, []);

  const clearRecovery = useCallback(() => setRecovery(false), []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      recovery,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      requestPasswordReset,
      updatePassword,
      clearRecovery,
    }),
    [
      session,
      profile,
      loading,
      recovery,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      requestPasswordReset,
      updatePassword,
      clearRecovery,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return context;
}
