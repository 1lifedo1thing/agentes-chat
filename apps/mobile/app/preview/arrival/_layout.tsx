import { Sheet } from "@lodev09/react-native-true-sheet/navigation/expo-router";
import { useMemo } from "react";
import { PERF_BENCH } from "@/lib/perf-bench";
import { PreviewOrg } from "@/providers/org";
import { LandOn } from "@/ui/navigation";
import { useRouteSheetOptions } from "@/ui/Sheet";

/**
 * Measuring builds only: the welcome's sheets (ADR 0264's addendum) on stand-in words, presented as the app presents
 * them (route sheets of TrueSheet: the AI and the photo sized to what they hold, the system's questions and the tour of
 * the screen's height), over a plain screen that walks them (`-perfOpen agenteschat://preview/arrival`; Android:
 * `android-screens.sh`). A store build has none of this: the route leaves for the app's start.
 */
export default function PreviewArrival() {
  return PERF_BENCH ? <Sheets /> : <LandOn href="/" />;
}

function Sheets() {
  const sheet = useRouteSheetOptions();
  const auto = useMemo(() => sheet(["auto"]), [sheet]);
  const full = useMemo(() => sheet([1]), [sheet]);
  return (
    <PreviewOrg>
      <Sheet screenOptions={auto}>
        <Sheet.Screen name="index" />
        <Sheet.Screen name="ai" options={auto} />
        <Sheet.Screen name="photo" options={auto} />
        <Sheet.Screen name="permissions" options={full} />
        <Sheet.Screen name="tour" options={full} />
      </Sheet>
    </PreviewOrg>
  );
}
