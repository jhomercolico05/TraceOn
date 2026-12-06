import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  Image,
  ImageBackground,
  TouchableOpacity,
  Animated,
  Easing,
  useWindowDimensions,
  ScrollView,
  StyleSheet,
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
const slideSceneStyles = StyleSheet.create({
  slideScene: {
    flex: 1,
    minHeight: 160,
  },
  gradientContainer: {
    flex: 1,
    width: "100%",
    borderRadius: 24,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(20,97,74,0.08)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  featureImage: {
    width: "85%",
    height: "85%",
    maxWidth: 280,
    maxHeight: 280,
  },
});

function SlideScene({ feature }) {
  return (
    <View style={slideSceneStyles.slideScene}>
      <LinearGradient
        colors={feature.scene}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={slideSceneStyles.gradientContainer}
      >
        <Image
          source={feature.image}
          resizeMode="contain"
          style={slideSceneStyles.featureImage}
        />
      </LinearGradient>
    </View>
  );
}

export default function WelcomeScreen({ navigation }) {
  const { width, height } = useWindowDimensions();
  const cardTop = Math.round(height * CARD_RATIO);
  const slideWidth = width - CARD_PADDING * 2;
  const slideCount = FEATURES.length;
  const [currentSlide, setCurrentSlide] = useState(0);

  // ScrollView ref for programmatic scroll
  const scrollViewRef = useRef(null);

  // Hero transforms - use refs properly (not .current during render)
  const fade = useRef(new Animated.Value(0));
  const rise = useRef(new Animated.Value(18));

  // Sync currentSlide when user swipes
  const onMomentumScrollEnd = useCallback((event) => {
    const offset = event.nativeEvent.contentOffset.x;
    const index = Math.round(offset / slideWidth);
    if (index >= 0 && index < slideCount && index !== currentSlide) {
      setCurrentSlide(index);
    }
  }, [slideWidth, slideCount, currentSlide]);

  // Animate hero entrance
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade.current, { toValue: 1, duration: 600, useNativeDriver: false, easing: Easing.out(Easing.cubic) }),
      Animated.timing(rise.current, { toValue: 0, duration: 550, useNativeDriver: false, easing: Easing.out(Easing.cubic) }),
    ]).start();
  }, [fade, rise]);

  // Scroll to slide programmatically
  const goToSlide = useCallback((index) => {
    if (index < 0 || index >= slideCount) return;
    setCurrentSlide(index);
    scrollViewRef.current?.scrollTo({
      x: slideWidth * index,
      animated: true,
    });
  }, [slideCount, slideWidth]);

  const handleNext = () => goToSlide(currentSlide + 1);
  const handleBack = () => goToSlide(currentSlide - 1);
  const handleSkip = () => goToSlide(slideCount - 1);
  const isLast = currentSlide === slideCount - 1;

  const heroOpacity = fade.current.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
  // rise animates from 18 -> 0; interpolate with increasing inputRange
  const heroTranslateY = rise.current.interpolate({ inputRange: [0, 18], outputRange: [0, 18] });
  const heroTransform = [
    { opacity: heroOpacity },
    { translateY: heroTranslateY },
  ];

  return (
    <View style={styles.container}>
      <ImageBackground source={SCHOOL_BG} style={styles.bgImage} imageStyle={styles.bgImageStyle}>
        {/* Top status bar spacer */}
        <SafeAreaView edges={["top"]} style={{ height: cardTop }} />

        {/* Centered card */}
        <Animated.View style={[{ flex: 1 }, heroTransform]}>
          <SafeAreaView edges={["top"]} style={{ height: cardTop, paddingHorizontal: CARD_PADDING, paddingTop: 8 }}>
            {/* Logo + campus pill */}
            <View style={styles.logoRow}>
              <Image source={WELCOME_LOGO} style={styles.logo} resizeMode="contain" />
              <View style={styles.campusPill}>
                <Text style={styles.campusText}>CVSU CAMPUS</Text>
              </View>
            </View>

            {/* Hero text */}
            <View style={styles.heroTextContainer}>
              <Text style={styles.heroHeadline}>Lost it? Trace it back.</Text>
              <Text style={styles.heroTagline}>CVSU's community-powered lost &amp; found.</Text>
            </View>
          </SafeAreaView>

          {/* Card — white rounded sheet sliding up */}
          <View style={[{ flex: 1, marginTop: cardTop - CARD_TOP_RADIUS }, styles.card]}>
            <View style={styles.cardContent}>
              {/* Top bar: counter + skip/you're all set */}
              <View style={styles.topBar}>
                <View style={styles.counter}>
                  <Text style={styles.counterNumber}>{currentSlide + 1}</Text>
                  <Text style={styles.counterTotal}>/ {slideCount}</Text>
                </View>

                {!isLast ? (
                  <TouchableOpacity
                    onPress={handleSkip}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel="Skip to last slide"
                    style={styles.skipButton}
                  >
                    <Text style={styles.skipText}>Skip</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.allSetBadge}>
                    <Ionicons name="sparkles" size={12} color={COLORS.goldInk} />
                    <Text style={styles.allSetText}>You're all set</Text>
                  </View>
                )}
              </View>

              {/* Horizontal swipeable slides */}
              <View style={{ flex: 1, marginTop: 12 }}>
                <ScrollView
                  ref={scrollViewRef}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  scrollEventThrottle={16}
                  onMomentumScrollEnd={onMomentumScrollEnd}
                  decelerationRate="fast"
                  style={{ flex: 1 }}
                  contentContainerStyle={{ width: slideWidth * slideCount }}
                >
                  {FEATURES.map((feature) => (
                    <View key={feature.title} style={[styles.slidePage, { width: slideWidth }]}>
                      <SlideScene feature={feature} />
                      <View style={styles.slideInfo}>
                        <View style={styles.kickerRow}>
                          <View style={styles.kickerDot} />
                          <Text style={styles.kickerText}>{feature.kicker}</Text>
                        </View>
                        <Text style={styles.featureTitle} numberOfLines={1}>
                          {feature.title}
                        </Text>
                        <Text style={styles.featureDesc} numberOfLines={2}>
                          {feature.desc}
                        </Text>
                      </View>
                    </View>
                  ))}
                </ScrollView>
              </View>

              {/* Dots */}
              <View style={styles.dotsContainer}>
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

              {/* Navigation buttons: Back left, Next right */}
              <View style={styles.navButtons}>
                {currentSlide > 0 ? (
                  <TouchableOpacity
                    onPress={handleBack}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel="Previous slide"
                    style={styles.backButton}
                  >
                    <Ionicons name="arrow-back" size={15} color={COLORS.green} style={{ marginRight: 6 }} />
                    <Text style={styles.backButtonText}>Back</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={{ width: 120 }} />
                )}

                <TouchableOpacity
                  onPress={isLast ? () => navigation?.navigate("Login") : handleNext}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={isLast ? "Get started" : "Next slide"}
                  style={styles.nextButton}
                >
                  <LinearGradient
                    colors={[COLORS.green, COLORS.darkGreen]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.nextButtonGradient}
                  >
                    <Text style={styles.nextButtonText}>
                      {isLast ? "Get started" : "Next"}
                    </Text>
                    {!isLast ? (
                      <View style={styles.nextArrow}>
                        <Ionicons name="arrow-forward" size={15} color="#fff" />
                      </View>
                    ) : (
                      <Ionicons name="arrow-forward" size={17} color="#fff" style={{ marginLeft: 8 }} />
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </View>

              {/* Login link */}
              <View style={styles.loginLink}>
                <TouchableOpacity onPress={() => navigation?.navigate("Login")} hitSlop={8} accessibilityRole="button">
                  <Text style={styles.loginText}>
                    Already have an account?{" "}
                    <Text style={styles.loginLinkText}>Log in</Text>
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Animated.View>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  bgImage: { flex: 1 },
  bgImageStyle: { flex: 1 },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  logo: { width: 84, height: 84 },
  campusPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(245,197,24,0.22)",
  },
  campusText: { fontSize: 11.5, fontWeight: "800", letterSpacing: 1.4, color: COLORS.goldInk },
  heroTextContainer: { marginTop: 10, paddingRight: 20 },
  heroHeadline: {
    fontSize: 33,
    fontWeight: "800",
    color: COLORS.darkGreen,
    lineHeight: 39,
    letterSpacing: -0.5,
    maxWidth: 300,
  },
  heroTagline: {
    marginTop: 6,
    fontSize: 14.5,
    fontWeight: "500",
    color: COLORS.gray,
    lineHeight: 20.5,
    letterSpacing: 0.2,
    maxWidth: 300,
  },
  card: {
    borderTopLeftRadius: CARD_TOP_RADIUS,
    borderTopRightRadius: CARD_TOP_RADIUS,
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 8,
  },
  cardContent: { flex: 1, paddingHorizontal: CARD_PADDING, paddingBottom: 8 },
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  counter: { flexDirection: "row", alignItems: "baseline" },
  counterNumber: { fontSize: 22, fontWeight: "800", color: COLORS.darkGreen, lineHeight: 25 },
  counterTotal: { fontSize: 12.5, fontWeight: "600", color: COLORS.gray, marginBottom: 2 },
  skipButton: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: COLORS.lightGreen,
  },
  skipText: { fontSize: 13, fontWeight: "700", color: COLORS.green },
  allSetBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: "rgba(245,197,24,0.22)",
  },
  allSetText: { marginLeft: 5, fontSize: 12, fontWeight: "700", color: COLORS.goldInk },
  slidePage: { flex: 1, height: "100%" },
  slideInfo: { paddingTop: 12 },
  kickerRow: { flexDirection: "row", alignItems: "center" },
  kickerDot: { width: 18, height: 3, borderRadius: 2, backgroundColor: COLORS.gold },
  kickerText: { marginLeft: 8, fontSize: 10.5, fontWeight: "800", letterSpacing: 1.6, color: COLORS.green },
  featureTitle: { marginTop: 6, fontSize: 20, fontWeight: "800", color: COLORS.darkGreen, letterSpacing: -0.3 },
  featureDesc: { marginTop: 6, fontSize: 13.5, lineHeight: 19.5, color: COLORS.gray, paddingRight: 6 },
  dotsContainer: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 10 },
  navButtons: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 18,
    minHeight: 48,
    minWidth: 120,
    borderWidth: 1.5,
    borderColor: "rgba(20,97,74,0.3)",
  },
  backButtonText: { fontSize: 15, fontWeight: "700", color: COLORS.green },
  nextButton: {
    borderRadius: 999,
    overflow: "hidden",
    shadowColor: COLORS.darkGreen,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
    minWidth: 120,
  },
  nextButtonGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 13,
    paddingHorizontal: 24,
    minHeight: 48,
  },
  nextButtonText: { fontSize: 15, fontWeight: "800", color: "#fff", letterSpacing: 0.2 },
  nextArrow: {
    marginLeft: 10,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  loginLink: { alignItems: "center", paddingTop: 11, paddingBottom: 6 },
  loginText: { fontSize: 13, color: COLORS.gray },
  loginLinkText: { fontWeight: "800", color: COLORS.green },
});