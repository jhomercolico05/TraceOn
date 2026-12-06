import React, { useEffect, useState } from "react";
import { Animated, Easing, Image, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

const LOGO = require("../assets/welcome-logo.png");

const COLORS = {
  green: "#14614A",
  darkGreen: "#0B4433",
  gold: "#F5C518",
  cream: "#F7F4EA",
  lightGreen: "#E3ECE4",
  gray: "#4F5F57",
};

/**
 * Short, animated launch splash: the logo springs in with a pulsing gold ring,
 * the "TraceOn" wordmark rises in, and a gold progress bar sweeps across.
 * Purely presentational — the parent decides when to unmount it.
 */
export default function AppSplash() {
  const [logoScale] = useState(() => new Animated.Value(0.5));
  const [logoOpacity] = useState(() => new Animated.Value(0));
  const [nameOpacity] = useState(() => new Animated.Value(0));
  const [nameRise] = useState(() => new Animated.Value(14));
  const [tagOpacity] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));
  const [ringScale] = useState(() => new Animated.Value(0.9));
  const [ringOpacity] = useState(() => new Animated.Value(0.5));
  const [bar] = useState(() => new Animated.Value(0));

  useEffect(() => {
    // Logo pop-in.
    Animated.parallel([
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 6,
        tension: 80,
        useNativeDriver: false,
      }),
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: false,
      }),
    ]).start();

    // Wordmark, tagline and progress bar.
    Animated.parallel([
      Animated.timing(glow, {
        toValue: 1,
        duration: 700,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }),
      Animated.timing(nameOpacity, {
        toValue: 1,
        duration: 420,
        delay: 220,
        useNativeDriver: false,
      }),
      Animated.timing(nameRise, {
        toValue: 0,
        duration: 480,
        delay: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(tagOpacity, {
        toValue: 1,
        duration: 420,
        delay: 460,
        useNativeDriver: false,
      }),
      Animated.timing(bar, {
        toValue: 1,
        duration: 1650,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: false,
      }),
    ]).start();

    // Looping gold ring pulse around the logo.
    const ring = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(ringScale, {
            toValue: 1.4,
            duration: 1100,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(ringOpacity, {
            toValue: 0,
            duration: 1100,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
        ]),
        Animated.parallel([
          Animated.timing(ringScale, { toValue: 0.9, duration: 0, useNativeDriver: false }),
          Animated.timing(ringOpacity, { toValue: 0.5, duration: 0, useNativeDriver: false }),
        ]),
      ])
    );
    const startRing = setTimeout(() => ring.start(), 320);

    return () => {
      clearTimeout(startRing);
      ring.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const glowOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0, 0.2] });
  const barWidth = bar.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });

  return (
    <LinearGradient
      colors={["#FBF9F1", COLORS.cream, COLORS.lightGreen]}
      locations={[0, 0.55, 1]}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={styles.root}
    >
      <Animated.View style={[styles.glow, { opacity: glowOpacity }]} />

      <View style={styles.center}>
        <View style={styles.logoWrap}>
          <Animated.View
            style={[styles.ring, { opacity: ringOpacity, transform: [{ scale: ringScale }] }]}
          />
          <Animated.View style={{ opacity: logoOpacity, transform: [{ scale: logoScale }] }}>
            <View style={styles.logoBadge}>
              <Image source={LOGO} style={styles.logo} />
            </View>
          </Animated.View>
        </View>

        <Animated.View
          style={{
            alignItems: "center",
            opacity: nameOpacity,
            transform: [{ translateY: nameRise }],
          }}
        >
          <Text style={styles.name}>
            Trace<Text style={styles.nameAccent}>On</Text>
          </Text>
          <Animated.Text style={[styles.tagline, { opacity: tagOpacity }]}>
            CAMPUS LOST &amp; FOUND
          </Animated.Text>
        </Animated.View>
      </View>

      <View style={styles.barTrack}>
        <Animated.View style={[styles.barFill, { width: barWidth }]} />
      </View>
      <Text style={styles.footer}>CvSU Main Campus</Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  glow: {
    position: "absolute",
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: COLORS.gold,
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
  },
  logoWrap: {
    width: 128,
    height: 128,
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    position: "absolute",
    width: 104,
    height: 104,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: "rgba(245,197,24,0.65)",
  },
  logoBadge: {
    width: 104,
    height: 104,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#fff",
    borderWidth: 2,
    borderColor: "rgba(245,197,24,0.85)",
    shadowColor: COLORS.darkGreen,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 12,
  },
  logo: {
    width: "100%",
    height: "100%",
  },
  name: {
    marginTop: 26,
    fontSize: 40,
    fontWeight: "800",
    letterSpacing: -0.8,
    color: COLORS.darkGreen,
  },
  nameAccent: {
    color: COLORS.gold,
  },
  tagline: {
    marginTop: 8,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 3.2,
    color: COLORS.green,
  },
  barTrack: {
    position: "absolute",
    bottom: 76,
    width: 120,
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
    backgroundColor: "rgba(20,97,74,0.14)",
  },
  barFill: {
    height: "100%",
    borderRadius: 2,
    backgroundColor: COLORS.gold,
  },
  footer: {
    position: "absolute",
    bottom: 48,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1,
    color: COLORS.gray,
  },
});
