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

export default function ResetPasswordScreen({ navigation }) {
  const { updatePassword, clearRecovery } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function handleUpdate() {
    if (submitting) return;

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      await updatePassword(password);
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <SafeAreaView className="flex-1 bg-background">
        <StatusBar barStyle="dark-content" />
        <ScreenEntrance>
          <View className="flex-1 items-center justify-center px-6">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-primary/10">
              <Ionicons name="checkmark-circle" size={34} color="#14614A" />
            </View>
            <Text className="mt-4 text-[22px] font-bold text-foreground">
              Password updated
            </Text>
            <Text className="mt-2 text-center text-[13px] leading-5 text-muted-foreground">
              You can now use your new password the next time you sign in.
            </Text>
            <Pressable
              onPress={clearRecovery}
              accessibilityRole="button"
              className="mt-6 h-12 w-full items-center justify-center rounded-2xl bg-primary"
            >
              <Text className="font-semibold text-white">Continue to TraceOn</Text>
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
            {/* ---------- TITLE ---------- */}
            <View className="mt-8">
              <Text className="mt-2 text-[30px] font-bold leading-[36px] text-foreground">
                Set a new password
              </Text>
              <Text className="mt-3 text-[14px] leading-5 text-muted-foreground">
                Choose a password you have not used before. It needs to be at
                least 8 characters.
              </Text>
            </View>

            {/* ---------- FORM ---------- */}
            <View className="mt-5 rounded-2xl border border-border bg-card p-4">
              <Text className="mb-1.5 text-[13px] font-medium text-foreground">
                New password
              </Text>
              <View className="h-14 flex-row items-center rounded-xl border border-border bg-muted px-4">
                <Ionicons name="lock-closed-outline" size={18} color="#8A938C" />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  placeholder="Create a new password"
                  placeholderTextColor="#8A938C"
                  className="ml-3 flex-1 text-[15px] font-medium text-foreground"
                />
                <Pressable
                  onPress={() => setShowPassword((value) => !value)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={19}
                    color="#8A938C"
                  />
                </Pressable>
              </View>

              <Text className="mb-1.5 mt-4 text-[13px] font-medium text-foreground">
                Re-enter password
              </Text>
              <View className="h-14 flex-row items-center rounded-xl border border-border bg-muted px-4">
                <Ionicons name="lock-closed-outline" size={18} color="#8A938C" />
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  placeholder="Type it again"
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
                onPress={handleUpdate}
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
                    Update password
                  </Text>
                )}
              </Pressable>
            </View>

            <Pressable
              onPress={() => navigation?.navigate("ForgotPassword")}
              className="mt-5 self-center py-2"
            >
              <Text className="text-[13px] text-muted-foreground">
                Link expired?{" "}
                <Text className="font-semibold text-primary">Request a new one</Text>
              </Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </ScreenEntrance>
    </SafeAreaView>
  );
}
