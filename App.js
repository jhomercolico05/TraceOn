import "./global.css";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { AuthProvider, useAuth } from "./context/AuthProvider";

import WelcomeScreen from "./pages/auth/WelcomeScreen";
import LoginScreen from "./pages/auth/LoginScreen";
import RegisterScreen from "./pages/auth/RegisterScreen";
import ForgotPasswordScreen from "./pages/auth/ForgotPasswordScreen";
import ResetPasswordScreen from "./pages/auth/ResetPasswordScreen";
import HomeScreen from "./pages/main/HomeScreen";
import ReportScreen from "./pages/main/ReportScreen";
import ClaimsScreen from "./pages/main/ClaimsScreen";
import ProfileScreen from "./pages/main/ProfileScreen";
import MapScreen from "./pages/MapScreen";
import BottomTabs from "./components/BottomTabs";
import AppSplash from "./components/AppSplash";

function Placeholder({ name, navigation }) {
  return (
    <SafeAreaView className="flex-1 items-center justify-center bg-cream">
      <Text className="text-[22px] font-bold text-primary-dark">{name}</Text>
      <Text className="mt-2 text-gray-500">Coming soon</Text>
      <Pressable
        onPress={() => navigation.goBack()}
        className="mt-6 rounded-xl bg-primary px-6 py-3"
      >
        <Text className="font-semibold text-white">Go back</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const SCREENS = {
  Welcome: WelcomeScreen,
  Login: LoginScreen,
  Register: RegisterScreen,
  ForgotPassword: ForgotPasswordScreen,
  ResetPassword: ResetPasswordScreen,
  Home: HomeScreen,
  Map: MapScreen,
  Report: ReportScreen,
  Claims: ClaimsScreen,
  Profile: ProfileScreen,
};

// Tabs visible once signed in.
const TABS = ["Home", "Map", "Report", "Claims", "Profile"];

function Shell() {
  const { session, loading, recovery } = useAuth();
  const signedIn = Boolean(session);

  const [stack, setStack] = useState([{ name: "Welcome", params: null }]);

  // Launch splash: show for a short minimum time (and while auth resolves),
  // then fade it out to reveal the app.
  const [minElapsed, setMinElapsed] = useState(false);
  const [splashVisible, setSplashVisible] = useState(true);
  const [appMounted, setAppMounted] = useState(false);
  const splashOpacity = useRef(new Animated.Value(1));

  useEffect(() => {
    const t = setTimeout(() => setMinElapsed(true), 1900);
    return () => clearTimeout(t);
  }, []);

  const splashShouldShow = !minElapsed || loading;

  useEffect(() => {
    if (splashShouldShow) return;
    // Mount the app as the splash begins to fade so the first screen's
    // entrance animation plays during the reveal.
    setAppMounted(true);
    Animated.timing(splashOpacity.current, {
      toValue: 0,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) setSplashVisible(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splashShouldShow]);

  // Signing in opens the app; signing out drops back to Welcome. While a
  // password-recovery link is open we hold the reset screen instead.
  useEffect(() => {
    if (recovery) return;
    setStack([{ name: signedIn ? "Home" : "Welcome", params: null }]);
  }, [signedIn, recovery]);

  useEffect(() => {
    if (recovery) setStack([{ name: "ResetPassword", params: null }]);
  }, [recovery]);

  const currentEntry = stack[stack.length - 1];
  const current = currentEntry.name;
  const Screen = SCREENS[current];

  const navigation = {
    navigate: (name, params = null) =>
      setStack((s) => [...s, { name, params }]),
    goBack: () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)),
    canGoBack: () => stack.length > 1,
    // Resetting drops the rest of the stack.
    reset: (name, params = null) => setStack([{ name, params }]),
    // Used by screens that consume a one-off param (e.g. open this report).
    setParams: (params) =>
      setStack((s) => {
        if (s.length === 0) return s;
        const next = s.slice();
        next[next.length - 1] = { ...next[next.length - 1], params };
        return next;
      }),
  };

  // Switching tabs replaces the current tab in place, so the back stack does
  // not grow every time you tap between Home, Map, Report and so on.
  function openTab(tab) {
    setStack((s) => {
      for (let i = s.length - 1; i >= 0; i -= 1) {
        if (TABS.includes(s[i].name)) {
          return [...s.slice(0, i), { name: tab, params: null }];
        }
      }
      return [...s, { name: tab, params: null }];
    });
  }

  return (
    <View className="flex-1">
      {appMounted && (
        <>
          {Screen ? (
            <Screen navigation={navigation} route={currentEntry} />
          ) : (
            <Placeholder name={current} navigation={navigation} />
          )}
          {signedIn && TABS.includes(current) && (
            <BottomTabs current={current} onNavigate={openTab} />
          )}
        </>
      )}
      {splashVisible && (
        <Animated.View
          style={[StyleSheet.absoluteFill, { opacity: splashOpacity.current }]}
          pointerEvents={splashShouldShow ? "auto" : "none"}
        >
          <AppSplash />
        </Animated.View>
      )}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </SafeAreaProvider>
  );
}