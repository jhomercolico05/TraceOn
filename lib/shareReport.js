import { Platform, Share } from "react-native";

const FALLBACK_BASE_URL = "https://traceon.app";

function getBaseUrl() {
  const configured = process.env.EXPO_PUBLIC_WEB_URL;
  if (configured) return configured.replace(/\/+$/, "");

  if (
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    window.location?.origin
  ) {
    return window.location.origin;
  }

  return FALLBACK_BASE_URL;
}

export function getReportShareUrl(item) {
  return `${getBaseUrl()}/report/${item?.id ?? ""}`;
}

export function buildReportShareMessage(item) {
  const url = getReportShareUrl(item);
  const kind =
    item?.type === "found"
      ? "Found"
      : item?.type === "returned"
        ? "Returned"
        : "Lost";

  const lines = [`${kind}: ${item?.title || "Reported item"}`];
  if (item?.description?.trim()) lines.push(item.description.trim());
  if (item?.location_name) lines.push(`Location: ${item.location_name}`);
  lines.push("", `View on TraceOn: ${url}`);

  return { url, title: item?.title || "TraceOn report", message: lines.join("\n") };
}

/**
 * Shares a report using the platform sheet on native and the Web Share API on
 * web, falling back to copying the link when the browser has no share support.
 * Resolves to "shared" | "copied" | "cancelled" | "unavailable".
 */
export async function shareReport(item) {
  const { url, title, message } = buildReportShareMessage(item);

  if (Platform.OS === "web") {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, text: message, url });
        return "shared";
      } catch (error) {
        if (error?.name === "AbortError") return "cancelled";
        // Fall through to the clipboard fallback.
      }
    }

    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        return "copied";
      } catch {
        return "unavailable";
      }
    }

    return "unavailable";
  }

  const result = await Share.share({ title, message, url });
  return result?.action === Share.dismissedAction ? "cancelled" : "shared";
}

/**
 * Copies the report link on web. There is no clipboard module bundled with the
 * app on native, so it falls back to the system share sheet there.
 * Resolves to the URL when it was copied/shared, or null when cancelled.
 */
export async function copyReportLink(item) {
  const url = getReportShareUrl(item);

  if (Platform.OS === "web") {
    await navigator.clipboard.writeText(url);
    return url;
  }

  const result = await Share.share({ message: url, url, title: item?.title });
  return result?.action === Share.dismissedAction ? null : url;
}
