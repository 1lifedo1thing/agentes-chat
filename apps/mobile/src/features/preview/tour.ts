import { File, Paths } from "expo-file-system";
import { useEffect, useState } from "react";
import { useLaunched } from "@/features/launch/launched";
import { logPerf } from "@/lib/perf-bench";

/** One moment of a scripted walk: what is done, and how long it rests before the next. */
export interface TourStep {
  name: string;
  ms: number;
  run?: () => void;
  /**
   * Only readies the next step (a sheet closing before another opens): not said, so the script takes no picture of it,
   * and a slow picture of it can't make the script miss the next step.
   */
  quiet?: boolean;
}

/**
 * The step just done, also in a file of the app's own (`Documents/preview-step.txt`): the Simulator's log reaches the
 * script that takes the pictures seconds late, the file at once (`xcrun simctl get_app_container`).
 */
export function noteStep(name: string) {
  logPerf("previewStep", name);
  try {
    const file = new File(Paths.document, "preview-step.txt");
    file.write(`${Date.now()} ${name}\n`);
  } catch {
    // The log line is still there.
  }
}

/**
 * A screen that broke while drawing, in a measuring build: its words and stack in the log and in a file of the app's
 * own (`Documents/preview-error.txt`), which the script that takes the pictures keeps beside them.
 */
export function noteError(error: unknown) {
  const words = error instanceof Error ? `${error.message}\n${error.stack ?? ""}` : String(error);
  logPerf("screenError", words);
  try {
    new File(Paths.document, "preview-error.txt").write(words);
  } catch {
    // The log line is still there.
  }
}

/**
 * Measuring builds only: walks `steps` once the launch splash has left (`useLaunched`), saying each in the device log
 * once done (`[perf] previewStep "<name>"`): the script that takes the pictures waits for it, lets the screen settle and
 * takes one. `from` is the wait before the first step, and each next one waits its `ms` from the one before as it
 * actually ran: on a cold emulator the JS thread stalled for seconds, and steps timed from the screen's mount came all
 * at once, each picture a step behind. Returns the step in view, for the note on the screen.
 */
export function useTour(steps: readonly TourStep[], from = 1800): string {
  const [step, setStep] = useState("start");
  const launched = useLaunched();
  // biome-ignore lint/correctness/useExhaustiveDependencies: one walk per screen, once it is in view
  useEffect(() => {
    if (!launched) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const walk = (at: number, wait: number) => {
      const next = steps[at];
      if (!next) return;
      timer = setTimeout(() => {
        next.run?.();
        setStep(next.name);
        if (!next.quiet) noteStep(next.name);
        walk(at + 1, next.ms);
      }, wait);
    };
    walk(0, from);
    return () => clearTimeout(timer);
  }, [launched]);
  return step;
}
