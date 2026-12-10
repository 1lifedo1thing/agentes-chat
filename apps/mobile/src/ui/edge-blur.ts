/**
 * The soft edge where a conversation passes under the floating bar and under the field (`EdgeBlur`): a blur that grows
 * toward the screen's edge, in layers, under a wash of the page's color. Pure (no React Native import), so it is
 * unit-tested.
 *
 * iOS draws no variable blur a view can ask for, and a blur under a gradient mask loses its effect, so the blur is
 * stacked: each layer reaches less far from the edge and blurs a little more, and they add up toward the edge. Every
 * layer's own cut is a small step over the one before, under the wash, so no line shows where one ends.
 */

export type Edge = "top" | "bottom";

export interface EdgeLayer {
  /** How far from the edge it reaches, as a share of the band (1: the whole band). */
  reach: number;
  /** Its blur (expo-blur's 0 to 100). */
  intensity: number;
}

/** From the widest and faintest to the shortest and strongest, as they are stacked from the bottom up. */
export const EDGE_LAYERS: readonly EdgeLayer[] = [
  { reach: 1, intensity: 4 },
  { reach: 0.72, intensity: 8 },
  { reach: 0.48, intensity: 14 },
  { reach: 0.26, intensity: 24 },
];

/**
 * The page's color over the blur, at `edgeAlpha` on the edge, still strong at `hold` (a share of the band: the status
 * bar at the top, the field's foot at the bottom) and gone at the band's far end, so what passes under a bar's items
 * reads as color only and the conversation comes back clear past it. `locations` run from the band's top down, as the
 * gradient draws them, whichever its edge.
 */
export function edgeWash(
  edge: Edge,
  hold: number,
  edgeAlpha = 0.92,
): { alphas: [number, number, number]; locations: [number, number, number] } {
  const at = Math.min(0.9, Math.max(0, hold));
  const held = edgeAlpha * 0.86;
  return edge === "top"
    ? { alphas: [edgeAlpha, held, 0], locations: [0, at, 1] }
    : { alphas: [0, held, edgeAlpha], locations: [0, 1 - at, 1] };
}
