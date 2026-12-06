import React, { useState } from "react";
import {
  ActivityIndicator,
  Modal,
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

const COURSES = [
  "BS Information Technology",
  "BS Computer Science",
  "BS Computer Engineering",
  "BS Civil Engineering",
  "BS Electrical Engineering",
  "BS Electronics Engineering",
  "BS Agricultural and Biosystems Engineering",
  "BS Agriculture",
  "BS Agribusiness Management",
  "BS Biology",
  "BS Chemistry",
  "BS Environmental Science",
  "BS Mathematics",
  "BS Statistics",
  "BS Accountancy",
  "BS Business Administration",
  "BS Economics",
  "BS Entrepreneurship",
  "BS Hospitality Management",
  "BS Tourism Management",
  "BS Nursing",
  "BS Psychology",
  "BS Social Work",
  "Bachelor of Elementary Education",
  "Bachelor of Secondary Education",
  "Bachelor of Arts in Communication",
  "Bachelor of Arts in English Language",
  "Bachelor of Arts in Political Science",
  "Doctor of Veterinary Medicine",
  "Other",
];

// Reusable input row (icon + text field). Move to components/common/ later.
function FormField({ label, icon, right, ...inputProps }) {
  return (
    <View className="mb-3">
      <Text className="mb-1.5 text-[13px] font-medium text-foreground">
        {label}
      </Text>
      <View className="h-14 flex-row items-center rounded-xl border border-border bg-muted px-4">
        <Ionicons name={icon} size={18} color="#8A938C" />
        <TextInput
          placeholderTextColor="#8A938C"
          className="ml-3 flex-1 text-[15px] font-medium text-foreground"
          {...inputProps}
        />
        {right}
      </View>
    </View>
  );
}

function SelectField({ label, icon, value, placeholder, onPress }) {
  return (
    <View className="mb-3">
      <Text className="mb-1.5 text-[13px] font-medium text-foreground">
        {label}
      </Text>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        className="h-14 flex-row items-center rounded-xl border border-border bg-muted px-4 active:opacity-80"
      >
        <Ionicons name={icon} size={18} color="#8A938C" />
        <Text
          className={`ml-3 flex-1 text-[15px] font-medium ${
            value ? "text-foreground" : "text-muted-foreground"
          }`}
          numberOfLines={1}
        >
          {value || placeholder}
        </Text>
        <Ionicons name="chevron-down" size={18} color="#8A938C" />
      </Pressable>
    </View>
  );
}

export default function RegisterScreen({ navigation }) {
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [program, setProgram] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [courseOpen, setCourseOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  async function handleCreate() {
    if (submitting) return;

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (!agreed) {
      setError("Please accept the privacy notice to continue.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const result = await signUp({ fullName, email, program, password });
      if (result.needsConfirmation) setNeedsConfirmation(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (needsConfirmation) {
    return (
      <SafeAreaView className="flex-1 bg-background">
        <ScreenEntrance>
          <View className="flex-1 items-center justify-center px-6">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-primary/10">
              <Ionicons name="mail-open-outline" size={32} color="#14614A" />
            </View>
            <Text className="mt-4 text-[22px] font-bold text-foreground">
              Check your email
            </Text>
            <Text className="mt-2 text-center text-[13px] leading-5 text-muted-foreground">
              We sent a confirmation link to {email.trim()}. Open it, then sign
              in with your password.
            </Text>
            <Pressable
              onPress={() => navigation?.navigate("Login")}
              className="mt-6 h-12 w-full items-center justify-center rounded-2xl bg-primary"
            >
              <Text className="font-semibold text-white">Go to sign in</Text>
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
          {/* ---------- HEADER: logo + close ---------- */}
          <View className="mt-3 flex-row items-center justify-between">
            <View className="flex-row items-center">
              <View className="h-11 w-11 items-center justify-center rounded-xl bg-primary">
                <Ionicons name="location-outline" size={22} color="#fff" />
                <View className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-accent" />
              </View>
              <Text className="ml-3 text-[26px] font-semibold text-foreground">
                Trace<Text className="text-primary">On</Text>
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
          <View className="mt-7">
            <Text className="text-[11px] font-semibold tracking-widest text-primary">
              JOIN TRACEON
            </Text>
            <Text className="mt-2 text-[32px] font-bold leading-[38px] text-foreground">
              Create your account
            </Text>
            <Text className="mt-3 text-[14px] leading-5 text-muted-foreground">
              Use your CvSU details so the campus can verify you.
            </Text>
          </View>

          {/* ---------- FORM CARD ---------- */}
          <View className="mt-5 rounded-2xl border border-border bg-card p-4">
            <FormField
              label="Full name"
              icon="person-outline"
              value={fullName}
              onChangeText={setFullName}
              placeholder="Juan Dela Cruz"
            />

            <FormField
              label="CvSU email"
              icon="mail-outline"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="name@cvsu.edu.ph"
            />

            <SelectField
              label="Course"
              icon="school-outline"
              value={program}
              placeholder="Select your course"
              onPress={() => setCourseOpen(true)}
            />

            <FormField
              label="Password"
              icon="lock-closed-outline"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              placeholder="Create a password"
              right={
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
              }
            />

            <FormField
              label="Re-enter password"
              icon="lock-closed-outline"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showConfirmPassword}
              autoCapitalize="none"
              placeholder="Enter your password again"
              right={
                <Pressable
                  onPress={() => setShowConfirmPassword((value) => !value)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showConfirmPassword ? "Hide password" : "Show password"
                  }
                >
                  <Ionicons
                    name={
                      showConfirmPassword ? "eye-off-outline" : "eye-outline"
                    }
                    size={19}
                    color="#8A938C"
                  />
                </Pressable>
              }
            />

            {/* Agreement checkbox */}
            <Pressable
              onPress={() => setAgreed(!agreed)}
              className="mt-1 flex-row items-center"
            >
              <View
                className={`h-6 w-6 items-center justify-center rounded-md ${
                  agreed ? "bg-primary" : "border border-border bg-card"
                }`}
              >
                {agreed && <Ionicons name="checkmark" size={16} color="#fff" />}
              </View>
              <Text className="ml-3 flex-1 text-[11px] leading-4 text-muted-foreground">
                I agree to the Data Privacy Act (RA 10173) notice and the
                campus lost & found policy.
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

            {/* Create account */}
            <Pressable
              onPress={handleCreate}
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
                    Create account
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
          <Pressable
            onPress={() => navigation?.navigate("Login")}
            className="mt-6"
          >
            <Text className="text-[14px] text-muted-foreground">
              Already have an account?{" "}
              <Text className="font-semibold text-primary">Sign in</Text>
            </Text>
          </Pressable>

          <Text className="mt-3 text-[11px] text-muted-foreground">
            Accounts are limited to @cvsu.edu.ph email addresses.
          </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </ScreenEntrance>

      <Modal
        visible={courseOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCourseOpen(false)}
      >
        <View className="flex-1 justify-end bg-foreground/40">
          <Pressable
            onPress={() => setCourseOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Close course picker"
            className="absolute inset-0"
          />
          <SafeAreaView
            edges={["bottom"]}
            className="h-[70%] rounded-t-3xl bg-card"
          >
            <View className="flex-row items-center border-b border-border px-4 py-3">
              <Text className="flex-1 text-lg font-bold text-foreground">
                Select your course
              </Text>
              <Pressable
                onPress={() => setCourseOpen(false)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close"
                className="h-9 w-9 items-center justify-center rounded-full bg-muted"
              >
                <Ionicons name="close" size={18} color="#0E4A38" />
              </Pressable>
            </View>

            <ScrollView
              className="flex-1 px-4"
              contentContainerClassName="pb-6 pt-2"
              showsVerticalScrollIndicator={false}
            >
              {COURSES.map((course) => {
                const active = course === program;
                return (
                  <Pressable
                    key={course}
                    onPress={() => {
                      setProgram(course);
                      setCourseOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    className={`mb-1 flex-row items-center rounded-xl px-3 py-3 ${
                      active ? "bg-secondary" : "active:bg-muted"
                    }`}
                  >
                    <Text
                      className={`flex-1 text-[14px] ${
                        active
                          ? "font-semibold text-primary"
                          : "text-foreground"
                      }`}
                    >
                      {course}
                    </Text>
                    {active ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={18}
                        color="#14614A"
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}