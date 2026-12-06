import React, { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet } from "react-native";

/**
 * Fades and gently lifts its children into place on mount. Used to give auth
 * screens and the home screen a smooth entrance after the welcome slides.
 */
export default function ScreenEntrance({
  children,
  style,
  distance = 18,
  duration = 500,
  delay = 0,
}) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progress, duration, delay]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [distance, 0],
  });

  return (
    <Animated.View
      style={[styles.fill, style, { opacity: progress, transform: [{ translateY }] }]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
