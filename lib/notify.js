import { Alert, Platform } from "react-native";

/**
 * React Native Web's Alert is a no-op, so save/share feedback would disappear
 * on the web build. Use window.alert there and the native alert everywhere else.
 */
export function notify(title, message) {
  const body = message ? `${title}\n\n${message}` : title;

  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && typeof window.alert === "function") {
      window.alert(body);
    }
    return;
  }

  Alert.alert(title, message);
}
