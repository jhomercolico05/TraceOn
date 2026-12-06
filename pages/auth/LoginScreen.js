import React, { useState } from "react";
import {
  ActivityIndicator,
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { useAuth } from "../../context/AuthProvider";
import ScreenEntrance from "../../components/ScreenEntrance";

export default function LoginScreen({ navigation }) {
  const { signIn } = useAuth();
  const isMock = String(process.env.EXPO_PUBLIC_SUPABASE_URL || "").includes(
    "placeholder",
  );
  const [email, setEmail] = useState(
    isMock ? "student@cvsu.edu.ph" : "",
  );
  const [password, setPassword] = useState(isMock ? "password123" : "");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSignIn() {
    if (submitting) return;

    if (!email.trim() || !password) {
      setError("Enter your CvSU email and password.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <StatusBar barStyle="dark-content" />
      <ScreenEntrance>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          className="flex-1"
        >
          <ScrollView
          contentContainerClassName="px-4 pb-8"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ---------- HEADER: logo + close ---------- */}
          <View className="mt-3 flex-row items-center justify-between">
            <View className="flex-row items-center">
              <View className="h-11 w-11 items-center justify-center rounded-xl bg-primary">
                <Ionicons name="location-outline" size={22} color="#fff" />
                <View className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-accent" />
              </View>
              <Text className="ml-3 text-[26px] font-semibold text-foreground">
                TraceOn
              </Text>
            </View>

            <Pressable
              onPress={() => navigation?.goBack()}
              className="h-11 w-11 items-center justify-center rounded-xl bg-muted"
            >
              <Ionicons name="close" size={22} color="#8A938C" />
            </Pressable>
          </View>

          {/* ---------- TITLE ---------- */}
          <View className="mt-8">
            <Text className="text-[11px] font-semibold tracking-widest text-primary">
              WELCOME BACK
            </Text>
            <Text className="mt-2 text-[32px] font-bold leading-[38px] text-foreground">
              Sign in to TraceOn
            </Text>
            <Text className="mt-3 text-[14px] leading-5 text-muted-foreground">
              Keep track of your reports, possible matches, and claim updates.
            </Text>
          </View>

          {/* ---------- FORM CARD ---------- */}
          <View className="mt-5 rounded-2xl border border-border bg-card p-4">
            {/* Email */}
            <Text className="mb-1.5 text-[13px] font-medium text-foreground">
              CvSU email
            </Text>
            <View className="h-14 flex-row items-center rounded-xl border border-border bg-muted px-4">
              <Ionicons name="mail-outline" size={18} color="#8A938C" />
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="name@cvsu.edu.ph"
                placeholderTextColor="#8A938C"
                className="ml-3 flex-1 text-[15px] font-medium text-foreground"
              />
            </View>

            {/* Password */}
            <Text className="mb-1.5 mt-4 text-[13px] font-medium text-foreground">
              Password
            </Text>
            <View className="h-14 flex-row items-center rounded-xl border border-border bg-muted px-4">
              <Ionicons name="lock-closed-outline" size={18} color="#8A938C" />
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                placeholder="Enter your password"
                placeholderTextColor="#8A938C"
                className="ml-3 flex-1 text-[15px] font-medium text-foreground"
              />
              <Pressable
                onPress={() => setShowPassword((value) => !value)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={
                  showPassword ? "Hide password" : "Show password"
                }
              >
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={19}
                  color="#8A938C"
                />
              </Pressable>
            </View>

            {/* Forgot password */}
            <Pressable
              onPress={() =>
                navigation?.navigate("ForgotPassword", { email: email.trim() })
              }
              className="mt-3 self-end"
            >
              <Text className="text-[13px] font-semibold text-primary">
                Forgot password?
              </Text>
            </Pressable>

            {error ? (
              <View className="mt-3 flex-row items-center rounded-xl bg-destructive/10 px-3 py-2.5">
                <Ionicons name="alert-circle" size={16} color="#B42318" />
                <Text className="ml-2 flex-1 text-[12px] text-destructive">
                  {error}
                </Text>
              </View>
            ) : null}

            {/* Sign in */}
            <Pressable
              onPress={handleSignIn}
              disabled={submitting}
              accessibilityRole="button"
              className={`mt-4 h-14 flex-row items-center justify-center rounded-2xl bg-primary ${
                submitting ? "opacity-60" : "active:opacity-90"
              }`}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Text className="text-[16px] font-semibold text-white">
                    Sign in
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

          {/* ---------- FOOTER ---------- */}
          <View className="mt-6 h-px bg-border" />

          <Pressable
            onPress={() => navigation?.navigate("Register")}
            className="mt-4"
          >
            <Text className="text-[14px] text-muted-foreground">
              New to TraceOn?{" "}
              <Text className="font-semibold text-primary">
                Create an account
              </Text>
            </Text>
          </Pressable>

          <View className="mt-5 flex-row items-start">
            <Ionicons
              name="shield-checkmark-outline"
              size={14}
              color="#8A938C"
              style={{ marginTop: 2 }}
            />
            <Text className="ml-2 flex-1 text-[11px] leading-4 text-muted-foreground">
              Your information is handled under the Data Privacy Act of 2012
              (RA 10173).
            </Text>
          </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </ScreenEntrance>
    </SafeAreaView>
  );
}