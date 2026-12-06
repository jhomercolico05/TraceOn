import React, { useEffect, useState } from "react";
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

export default function ForgotPasswordScreen({ navigation, route }) {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState(route?.params?.email || "");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState("");
  const [resendError, setResendError] = useState("");

  // Count down the resend cooldown so students cannot spam the endpoint.
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((value) => (value <= 1 ? 0 : value - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleSend() {
    if (submitting) return;
    if (!email.trim()) {
      setError("Enter the email you signed up with.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      await requestPasswordReset(email);
      setResendNotice("");
      setResendError("");
      setCooldown(60);
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (resending || cooldown > 0) return;

    setResendNotice("");
    setResendError("");
    setResending(true);
    try {
      await requestPasswordReset(email);
      setResendNotice("New link sent. It can take a minute to arrive.");
      setCooldown(60);
    } catch (err) {
      setResendError(err.message);
    } finally {
      setResending(false);
    }
  }

  if (sent) {
    return (
      <SafeAreaView className="flex-1 bg-background">
        <StatusBar barStyle="dark-content" />
        <ScreenEntrance>
          <View className="flex-1 items-center justify-center px-6">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-primary/10">
              <Ionicons name="mail-open-outline" size={32} color="#14614A" />
            </View>
            <Text className="mt-4 text-[22px] font-bold text-foreground">
              Check your email
            </Text>
            <Text className="mt-2 text-center text-[13px] leading-5 text-muted-foreground">
              We sent a reset link to {email.trim()}. Open it on this device to
              choose a new password.
            </Text>

            {resendNotice ? (
              <Text className="mt-3 text-center text-[12px] text-primary">
                {resendNotice}
              </Text>
            ) : null}

            {cooldown > 0 ? (
              <Text className="mt-2 text-center text-[12px] text-muted-foreground">
                Didn&apos;t get it? You can resend in {cooldown}s.
              </Text>
            ) : (
              <Pressable
                onPress={handleResend}
                disabled={resending}
                accessibilityRole="button"
                className="mt-2 h-11 flex-row items-center justify-center self-center rounded-xl px-4"
              >
                {resending ? (
                  <ActivityIndicator color="#14614A" />
                ) : (
                  <Text className="text-[13px] font-semibold text-primary">
                    Resend link
                  </Text>
                )}
              </Pressable>
            )}

            {resendError ? (
              <View className="mt-1 flex-row items-center rounded-xl bg-destructive/10 px-3 py-2.5">
                <Ionicons name="alert-circle" size={16} color="#B42318" />
                <Text className="ml-2 flex-1 text-[12px] text-destructive">
                  {resendError}
                </Text>
              </View>
            ) : null}

            <Pressable
              onPress={() => navigation?.navigate("Login")}
              className="mt-6 h-12 w-full items-center justify-center rounded-2xl bg-primary"
            >
              <Text className="font-semibold text-white">Back to sign in</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setSent(false);
                setCooldown(0);
                setResendNotice("");
                setResendError("");
              }}
              className="mt-3 self-center py-2"
            >
              <Text className="text-[13px] font-semibold text-primary">
                Use a different email
              </Text>
            </Pressable>
          </View>
        </ScreenEntrance>
      </SafeAreaView>
    );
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
            {/* ---------- HEADER: back ---------- */}
            <View className="mt-3 flex-row items-center">
              <Pressable
                onPress={() => navigation?.goBack()}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                className="h-11 w-11 items-center justify-center rounded-xl bg-muted"
              >
                <Ionicons name="chevron-back" size={22} color="#0E4A38" />
              </Pressable>
            </View>

            {/* ---------- TITLE ---------- */}
            <View className="mt-7">
              <Text className="mt-2 text-[30px] font-bold leading-[36px] text-foreground">
                Reset your password
              </Text>
              <Text className="mt-3 text-[14px] leading-5 text-muted-foreground">
                Enter your CvSU email and we will send you a link to set a new
                password.
              </Text>
            </View>

            {/* ---------- FORM ---------- */}
            <View className="mt-5 rounded-2xl border border-border bg-card p-4">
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
                  autoCorrect={false}
                  placeholder="name@cvsu.edu.ph"
                  placeholderTextColor="#8A938C"
                  className="ml-3 flex-1 text-[15px] font-medium text-foreground"
                />
              </View>

              {error ? (
                <View className="mt-3 flex-row items-center rounded-xl bg-destructive/10 px-3 py-2.5">
                  <Ionicons name="alert-circle" size={16} color="#B42318" />
                  <Text className="ml-2 flex-1 text-[12px] text-destructive">
                    {error}
                  </Text>
                </View>
              ) : null}

              <Pressable
                onPress={handleSend}
                disabled={submitting}
                accessibilityRole="button"
                className={`mt-4 h-14 flex-row items-center justify-center rounded-2xl bg-primary ${
                  submitting ? "opacity-60" : "active:opacity-90"
                }`}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text className="text-[16px] font-semibold text-white">
                    Send reset link
                  </Text>
                )}
              </Pressable>
            </View>

            <Pressable
              onPress={() => navigation?.navigate("Login")}
              className="mt-5 self-center py-2"
            >
              <Text className="text-[13px] text-muted-foreground">
                Remembered it?{" "}
                <Text className="font-semibold text-primary">Sign in</Text>
              </Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </ScreenEntrance>
    </SafeAreaView>
  );
}
