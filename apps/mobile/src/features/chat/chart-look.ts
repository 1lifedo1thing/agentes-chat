import { type ChartSpec, formatChartValue } from "@agenteschat/client/lib/chart";

/**
 * What a tapped label says in a message's chart, in its subtitle's place: the label (drawn in semibold) and its
 * values ("S6" and "240 clientes"; each series named when there are several, as the web's tip says them).
 */
export function chartPick(spec: ChartSpec, i: number, locale: string): { label: string; value: string } {
  const label = spec.labels[i] ?? "";
  if (spec.type === "pie") return { label, value: formatChartValue(spec.series[0]?.values[i] ?? 0, spec.unit, locale) };
  const one = spec.series.length === 1;
  const value = spec.series
    .map((s) => {
      const v = formatChartValue(s.values[i] ?? 0, spec.unit, locale);
      return one || !s.name ? v : `${s.name} ${v}`;
    })
    .join(" · ");
  return { label, value };
}

/** Whether a chart names its series in a legend over it: bars or lines of more than one. */
export const chartLegend = (spec: ChartSpec) =>
  (spec.type === "bar" || spec.type === "line") && spec.series.length > 1;

/**
 * The room between a message's chart and its head: its legend close under the head (the plot keeps its own room under
 * the legend), a big number a step closer, any other plot a step apart.
 */
export function chartGap(spec: ChartSpec): number {
  if (chartLegend(spec)) return 8;
  return spec.type === "number" ? 12 : 16;
}
