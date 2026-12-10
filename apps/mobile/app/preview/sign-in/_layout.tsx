import { type NativeStackNavigationOptions, Stack } from "expo-router";
import { useMemo } from "react";
import { PERF_BENCH } from "@/lib/perf-bench";
import { coverBarOptions, LandOn, usePushedOptions, useSideInsets } from "@/ui/navigation";
import { useTheme } from "@/ui/theme";

/**
 * Measuring builds only: the sign-in's first screen and its e-mail step, the app's own screens with the sign-in pages'
 * options (clear over the sky, the system's back), walked by a script (`agenteschat://preview/sign-in`: android.yml's
 * `screens`). A store build has none of this.
 */
export default function PreviewSignInStack() {
  return PERF_BENCH ? <Pages /> : <LandOn href="/" />;
}

function Pages() {
  const { colors } = useTheme();
  const pushed = usePushedOptions();
  const side = useSideInsets();
  const page = useMemo(
    (): NativeStackNavigationOptions => ({
      ...pushed,
      ...coverBarOptions,
      contentStyle: { backgroundColor: colors.bg, ...side },
    }),
    [pushed, colors.bg, side],
  );
  // The first screen is the app's start signed out: no back.
  const first = useMemo(
    (): NativeStackNavigationOptions => ({ ...page, gestureEnabled: false, headerBackVisible: false }),
    [page],
  );
  return (
    <Stack screenOptions={page}>
      <Stack.Screen name="index" options={first} />
    </Stack>
  );
}
