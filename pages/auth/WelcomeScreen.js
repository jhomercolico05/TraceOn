import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  Image,
  ImageBackground,
  TouchableOpacity,
  Animated,
  Easing,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

const SCHOOL_BG = require("../../assets/images/cvsu.png");
const WELCOME_LOGO = require("../../assets/welcome-logo.png");

// Feature illustrations - drop your real PNGs into assets/images/features/
const COMMUNITY_IMG = require("../../assets/images/features/community.png");
const MAP_IMG = require("../../assets/images/features/map.png");
const VERIFIED_IMG = require("../../assets/images/features/verified.png");

const COLORS = {
  green: "#14614A",
  darkGreen: "#0B4433",
  deeper: "#083327",
  gold: "#F5C518",
  goldDeep: "#E0A800",
  goldInk: "#9A6B00",
  cream: "#F7F4EA",
  lightGreen: "#E3ECE4",
  gray: "#4F5F57",
  ink: "#0E2E24",
};

const CARD_RATIO = 0.6; // card occupies 60% of the screen height
const CARD_TOP_RADIUS = 28;
const CARD_PADDING = 24;

const FEATURES = [
  {
    title: "Community wall",
    kicker: "SHARE & SPOT",
    desc: "Every lost and found post in one feed, so the whole campus can help.",
    image: COMMUNITY_IMG,
    scene: ["#EAF3EC", "#F4F7F0"],
  },
  {
    title: "2D campus map",
    kicker: "PIN THE SPOT",
    desc: "Pin the exact building or room where an item was lost or found.",
    image: MAP_IMG,
    scene: ["#EAF1E5", "#F6F4E6"],
  },
  {
    title: "Verified claims",
    kicker: "SAFE RETURNS",
    desc: "Show proof of ownership before an item is released to keep things safe.",
    image: VERIFIED_IMG,
    scene: ["#E6F1EB", "#EFF5EF"],
  },
];

/* Full-width illustrated scene: feature image fills a gradient panel that
   grows to fill the available card space. */
function SlideScene({ feature }) {
  return (
    <View style={{ flex: 1, minHeight: 160 }}>
      <LinearGradient
        colors={feature.scene}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          flex: 1,
          width: "100%",
          borderRadius: 24,
          overflow: "hidden",
          borderWidth: 1,
          borderColor: "rgba(20,97,74,0.08)",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Image
          source={feature.image}
          style={{ width: "100%", height: "100%" }}
          resizeMode="contain"
        />
      </LinearGradient>
    </View>
  );
}

const WelcomeScreen = ({ navigation }) => {
  const { width, height } = useWindowDimensions();
  const [currentSlide, setCurrentSlide] = useState(0);

  const slideCount = FEATURES.length;
  const cardTop = height * (1 - CARD_RATIO); // card = 60% of the screen
  const cardHeight = height * CARD_RATIO;
  const slideWidth = width - CARD_PADDING * 2; // width of one slide inside the card

  // Animated values - use refs properly (not .current during render)
  const fade = useRef(new Animated.Value(0));
  const rise = useRef(new Animated.Value(18));
  const trackX = useRef(new Animated.Value(0));

  // Entrance animation
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade.current, { toValue: 1, duration: 550, useNativeDriver: false }),
      Animated.timing(rise.current, { toValue: 0, duration: 550, useNativeDriver: false }),
    ]).start();
  }, [fade, rise]);

  // Slide the horizontal track so `index` becomes the visible slide.
  const goToSlide = (index) => {
    const target = Math.max(0, Math.min(index, slideCount - 1));
    if (target === currentSlide) return;
    setCurrentSlide(target);
    Animated.timing(trackX.current, {
      toValue: -target * slideWidth,
      duration: 340,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  };

  const handleNext = () => {
    if (currentSlide < slideCount - 1) goToSlide(currentSlide + 1);
    else navigation?.navigate("Register");
  };
  const handleBack = () => goToSlide(currentSlide - 1);
  const handleSkip = () => goToSlide(slideCount - 1);

  const isLast = currentSlide === slideCount - 1;
  const heroTransform = { opacity: fade.current, transform: [{ translateY: rise.current }] };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.deeper }}>
      {/* Hero image — covers the entire screen */}
      <ImageBackground source={SCHOOL_BG} resizeMode="cover" style={{ flex: 1 }}>
        {/* Cinematic gradient scrim over the whole picture */}
        <LinearGradient
          colors={[
            "rgba(8,51,39,0.92)",
            "rgba(11,68,51,0.55)",
            "rgba(11,68,51,0.4)",
            "rgba(8,51,39,0.86)",
          ]}
          locations={[0, 0.42, 0.64, 1]}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          pointerEvents="none"
        />

        {/* Hero content — overlaid on the full-screen picture */}
        <Animated.View style={[{ flex: 1 }, heroTransform]}>
          <SafeAreaView edges={["top"]} style={{ height: cardTop, paddingHorizontal: CARD_PADDING, paddingTop: 8 }}>
            {/* Logo + campus pill */}
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <View
                  style={{
                    width: 46,
                    height: 46,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 14,
                    backgroundColor: COLORS.green,
                    borderWidth: 1.5,
                    borderColor: "rgba(245,197,24,0.7)",
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.25,
                    shadowRadius: 8,
                    elevation: 5,
                  }}
                >
                  <Image source={WELCOME_LOGO} style={{ width: 27, height: 27 }} />
                </View>
                <Text style={{ marginLeft: 10, fontSize: 25, fontWeight: "800", color: "#fff", letterSpacing: -0.3 }}>
                  Trace<Text style={{ color: COLORS.gold }}>On</Text>
                </Text>
              </View>

              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: "rgba(255,255,255,0.35)",
                  backgroundColor: "rgba(255,255,255,0.08)",
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                }}
              >
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.gold }} />
                <Text style={{ marginLeft: 6, fontSize: 11, fontWeight: "700", color: "#fff", letterSpacing: 1 }}>
                  CvSU MAIN
                </Text>
              </View>
            </View>

            {/* Hero text, vertically centred in remaining space */}
            <View style={{ flex: 1, justifyContent: "center", paddingBottom: 16 }}>
              <Text style={{ fontSize: 11, fontWeight: "800", letterSpacing: 2.4, color: COLORS.gold }}>
                CAMPUS LOST & FOUND
              </Text>
              <Text style={{ marginTop: 9, fontSize: 33, lineHeight: 39, fontWeight: "800", color: "#fff", letterSpacing: -0.6 }}>
                Lost it?{"\n"}Trace it back.
              </Text>
              <Text style={{ marginTop: 10, fontSize: 13, lineHeight: 18, color: "rgba(255,255,255,0.82)", maxWidth: 300 }}>
                Report, track, and reclaim lost items across the CvSU Main Campus.
              </Text>
            </View>
          </SafeAreaView>
        </Animated.View>
      </ImageBackground>

      {/* Bottom cream card — 60% of the screen */}
      <Animated.View
        style={{
          position: "absolute",
          top: cardTop,
          left: 0,
          right: 0,
          height: cardHeight,
          backgroundColor: COLORS.cream,
          borderTopLeftRadius: CARD_TOP_RADIUS,
          borderTopRightRadius: CARD_TOP_RADIUS,
          opacity: fade.current,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: -6 },
          shadowOpacity: 0.18,
          shadowRadius: 16,
          elevation: 16,
        }}
      >
        {/* Grabber handle */}
        <View style={{ alignItems: "center", paddingTop: 10 }}>
          <View style={{ width: 42, height: 5, borderRadius: 3, backgroundColor: "rgba(11,68,51,0.16)" }} />
        </View>

        <View style={{ flex: 1, paddingHorizontal: CARD_PADDING, paddingTop: 8 }}>
          {/* Header: "1 / 3" + Skip */}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
              <Text style={{ fontSize: 22, fontWeight: "800", color: COLORS.darkGreen, lineHeight: 25 }}>
                {currentSlide + 1}
              </Text>
              <Text style={{ fontSize: 12.5, fontWeight: "600", color: COLORS.gray, marginBottom: 2 }}>
                {" "}/ {slideCount}
              </Text>
            </View>

            {!isLast ? (
              <TouchableOpacity
                onPress={handleSkip}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Skip to last slide"
                style={{
                  paddingVertical: 7,
                  paddingHorizontal: 14,
                  borderRadius: 999,
                  backgroundColor: COLORS.lightGreen,
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: COLORS.green }}>Skip</Text>
              </TouchableOpacity>
            ) : (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingVertical: 7,
                  paddingHorizontal: 13,
                  borderRadius: 999,
                  backgroundColor: "rgba(245,197,24,0.22)",
                }}
              >
                <Ionicons name="sparkles" size={12} color={COLORS.goldInk} />
                <Text style={{ marginLeft: 5, fontSize: 12, fontWeight: "700", color: COLORS.goldInk }}>
                  You're all set
                </Text>
              </View>
            )}
          </View>

          {/* Slide — show the current feature only (dots/Next/Back switch it) */}
          <View style={{ flex: 1, marginTop: 12, overflow: "hidden" }}>
            <Animated.View
              style={{
                flexDirection: "row",
                width: slideWidth * slideCount,
                height: "100%",
                transform: [{ translateX: trackX.current }],
              }}
            >
              {FEATURES.map((feature) => (
                <View key={feature.title} style={{ width: slideWidth, height: "100%" }}>
                  <SlideScene feature={feature} />
                  <View style={{ paddingTop: 12 }}>
                    <View style={{ flexDirection: "row", alignItems: "center" }}>
                      <View style={{ width: 18, height: 3, borderRadius: 2, backgroundColor: COLORS.gold }} />
                      <Text style={{ marginLeft: 8, fontSize: 10.5, fontWeight: "800", letterSpacing: 1.6, color: COLORS.green }}>
                        {feature.kicker}
                      </Text>
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{ marginTop: 6, fontSize: 20, fontWeight: "800", color: COLORS.darkGreen, letterSpacing: -0.3 }}
                    >
                      {feature.title}
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={{ marginTop: 6, fontSize: 13.5, lineHeight: 19.5, color: COLORS.gray, paddingRight: 6 }}
                    >
                      {feature.desc}
                    </Text>
                  </View>
                </View>
              ))}
            </Animated.View>
          </View>

          {/* Dots */}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 10 }}>
            {FEATURES.map((_, index) => {
              const active = index === currentSlide;
              return (
                <TouchableOpacity
                  key={index}
                  onPress={() => goToSlide(index)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={`Go to slide ${index + 1}`}
                  style={{ padding: 4 }}
                >
                  <View
                    style={{
                      height: 8,
                      width: active ? 24 : 8,
                      borderRadius: 4,
                      backgroundColor: active ? COLORS.green : "#C7CDC8",
                    }}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Navigation buttons */}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            {currentSlide > 0 ? (
              <TouchableOpacity
                onPress={handleBack}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Previous slide"
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 999,
                  paddingVertical: 12,
                  paddingHorizontal: 18,
                  minHeight: 48,
                  borderWidth: 1.5,
                  borderColor: "rgba(20,97,74,0.3)",
                }}
              >
                <Ionicons name="arrow-back" size={15} color={COLORS.green} style={{ marginRight: 6 }} />
                <Text style={{ fontSize: 15, fontWeight: "700", color: COLORS.green }}>Back</Text>
              </TouchableOpacity>
            ) : (
              <View />
            )}

            <TouchableOpacity
              onPress={handleNext}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={isLast ? "Get started" : "Next slide"}
              style={{
                borderRadius: 999,
                overflow: "hidden",
                shadowColor: COLORS.darkGreen,
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.3,
                shadowRadius: 12,
                elevation: 6,
              }}
            >
              <LinearGradient
                colors={[COLORS.green, COLORS.darkGreen]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  paddingVertical: 13,
                  paddingHorizontal: 24,
                  minHeight: 48,
                }}
              >
                <Text style={{ fontSize: 15, fontWeight: "800", color: "#fff", letterSpacing: 0.2 }}>
                  {isLast ? "Get started" : "Next"}
                </Text>
                {!isLast ? (
                  <View
                    style={{
                      marginLeft: 10,
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: "rgba(255,255,255,0.18)",
                    }}
                  >
                    <Ionicons name="arrow-forward" size={15} color="#fff" />
                  </View>
                ) : (
                  <Ionicons name="arrow-forward" size={17} color="#fff" style={{ marginLeft: 8 }} />
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* Login link */}
          <View style={{ alignItems: "center", paddingTop: 11, paddingBottom: 6 }}>
            <TouchableOpacity onPress={() => navigation?.navigate("Login")} hitSlop={8} accessibilityRole="button">
              <Text style={{ fontSize: 13, color: COLORS.gray }}>
                Already have an account?{" "}
                <Text style={{ fontWeight: "800", color: COLORS.green }}>Log in</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Animated.View>
    </View>
  );
};

export default WelcomeScreen;