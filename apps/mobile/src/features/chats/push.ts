import { Platform } from "react-native";
import { slideListeners } from "@/agent/live";
import { noteChatPush, PERF_BENCH } from "@/lib/perf-bench";

/** A confirmed tap, after a scroll or a long press has had its chance. Native transitionStart reaches JS
 * after the screen has been built, too late to keep avatar work out of that first render. Reuse the stack's
 * hold, including its timeout for a cancelled navigation. */
export function startChatPush(channelId: string) {
  if (PERF_BENCH) noteChatPush(channelId);
  if (Platform.OS === "ios") slideListeners.transitionStart();
}
