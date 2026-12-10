/**
 * A line drawn as a picture of content (a Drive card's preview, a sheet's cell): cut at the edge of a box that hides
 * what overflows, mid-letter as a crop is, never with "…". Far wider than any box, so it never wraps: one line with
 * `ellipsizeMode="clip"` would not do, Android drops the whole words that don't fit instead. `align`: the side of the
 * box a line shorter than it stands on (its `textAlign` too). Pure (no React Native import), so it is unit-tested.
 */
export function cropLine(align: "l" | "c" | "r" = "l") {
  return {
    width: 4000,
    alignSelf: align === "r" ? ("flex-end" as const) : align === "c" ? ("center" as const) : ("flex-start" as const),
  };
}
