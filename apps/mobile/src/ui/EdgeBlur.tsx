import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform, type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { EDGE_LAYERS, type Edge, edgeWash } from "./edge-blur";
import { withAlpha } from "./palette";
import { useTheme } from "./theme";

/**
 * The soft edges' blur: iOS only. The one switch for it: off, a conversation keeps only the wash under the bar, and the
 * field's box its own ground.
 */
export const EDGE_BLUR = Platform.OS === "ios";

/** `AccessibilityInfo.isReduceTransparencyEnabled` (iOS), kept up to date. */
function useReducedTransparency(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let alive = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((v) => {
        if (alive) setReduced(v);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceTransparencyChanged", setReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

/**
 * Where a conversation goes under the floating bar or the field (`edge`): it blurs more and more toward the screen's
 * edge (`EDGE_LAYERS`) under a wash of the page's `color` (`edgeWash`), as the system's soft edge does under its own
 * bars, so a message passing there dissolves instead of being cut by a ruler. Sized and placed by `style`; never in
 * the way of a touch. `wash: false` over a background, whose own band (`WallpaperBand`) is the wash. The wash alone on
 * Android, where blur is slow and weak, and with Reduce Transparency, where each layer would turn into a band of its
 * own.
 */
export function EdgeBlur({
  edge,
  color,
  hold,
  wash = true,
  style,
}: {
  edge: Edge;
  color: string;
  /** How far from the edge the wash stays strong, as a share of the band (`edgeWash`). */
  hold: number;
  wash?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { scheme } = useTheme();
  const reduced = useReducedTransparency();
  const blur = EDGE_BLUR && !reduced;
  const { alphas, locations } = edgeWash(edge, hold);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.band, style]}
    >
      {blur
        ? EDGE_LAYERS.map((layer) => (
            <BlurView
              key={layer.reach}
              intensity={layer.intensity}
              tint={scheme === "dark" ? "systemUltraThinMaterialDark" : "systemUltraThinMaterialLight"}
              style={[styles.layer, edge === "top" ? styles.top : styles.bottom, { height: `${layer.reach * 100}%` }]}
            />
          ))
        : null}
      {wash ? (
        <LinearGradient
          colors={[withAlpha(color, alphas[0]), withAlpha(color, alphas[1]), withAlpha(color, alphas[2])]}
          locations={locations}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { position: "absolute", left: 0, right: 0, overflow: "hidden" },
  layer: { position: "absolute", left: 0, right: 0 },
  top: { top: 0 },
  bottom: { bottom: 0 },
});
