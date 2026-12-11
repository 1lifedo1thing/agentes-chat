import { memo, useContext } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Icon, Text } from "@/ui";
import { RowGround } from "@/ui/Grouped";
import { AgentTile, Face } from "./Face";
import { cellPlace, groupCells, moreBadge } from "./group-face";
import { useColors } from "./hooks";

/** The most faces a group's face shows: two, on a diagonal. */
const FACES = 2;

/**
 * A conversation of several as one face: a personal workspace's group conversation (ADR 0159, amendment
 * of 2026-11-26) and, on the phone, every channel in place of a # (amendment of 2026-11-29). Its first two, agents
 * first, on a diagonal in the box of one face (`groupCells`), the second over the first and ringed in what the box
 * stands on (`ring`); one alone fills the box. Past two, how many more in a small "+N" on the free top-right corner
 * (`moreBadge`), ringed the same way. Agents in their sky (`AgentTile`), people in their photo or initials. With no one,
 * an empty tile with the people mark. Still frames: it sits in lists and bars.
 * Each agent at work in it (`working`) wears its own aura, never one sign for the group (ADR 0084 §26).
 */
export const GroupFace = memo(function GroupFace({
  agentIds,
  personIds = [],
  count,
  size,
  tile,
  ring,
  working,
}: {
  /** Its agents, in the order they joined (the channel list's `agentIds`). */
  agentIds: readonly string[];
  /** Its people other than the viewer, in the order they joined (the channel list's `personIds`). */
  personIds?: readonly string[];
  size: number;
  /** How many it has in all, when the ids hold only the first ones. */
  count?: number;
  /**
   * The fill of the "+N" and of the empty tile: the sunken tone, a step off a list's page, unless what it stands on is in that tone
   * (Android's bar, `ChannelPill`) and hands it one of its own.
   */
  tile?: string | undefined;
  /** What the box stands on, around a pair's second face (default its list row's ground, else the page's color). */
  ring?: string | undefined;
  /** Its agents at work now: their faces wear their aura. */
  working?: readonly string[] | undefined;
}) {
  const c = useColors();
  const ground = useContext(RowGround);
  // On Android the bar, sheets and lists all sit on surfaces as light as the sunken tone: the tonal fill is a step
  // off any of them.
  const fill = tile ?? (Platform.OS === "android" ? c.tonal : c.sunken);
  const members = [
    ...agentIds.map((id) => ({ type: "agent" as const, id })),
    ...personIds.map((id) => ({ type: "person" as const, id })),
  ];
  const shown = members.slice(0, FACES);
  const more = Math.max(count ?? members.length, members.length) - shown.length;
  const box = { width: size, height: size };
  if (shown.length === 0)
    return (
      <View
        style={[styles.empty, box, { borderRadius: Math.round(size * 0.3), backgroundColor: fill }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Icon name="members" size={Math.round(size * 0.4)} color={c.faint} />
      </View>
    );
  const g = groupCells(shown.length, size);
  const { cell } = g;
  const place = (i: number) => {
    const at = cellPlace(g, i);
    return "padding" in at ? [styles.cell, at, { backgroundColor: ring ?? ground ?? c.bg }] : [styles.cell, at];
  };
  return (
    <View style={box} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shown.map((m, i) => (
        <View key={`${m.type}:${m.id}`} style={place(i)}>
          {m.type === "agent" ? (
            <AgentTile agentId={m.id} size={cell} working={working?.includes(m.id) ?? false} />
          ) : (
            <Face who={m} size={cell} live={false} />
          )}
        </View>
      ))}
      {more > 0 ? <More more={more} size={size} fill={fill} ring={ring ?? ground ?? c.bg} /> : null}
    </View>
  );
});

/** The "+N" on a group's face's free top-right corner, ringed in what the box stands on (`moreBadge`). */
function More({ more, size, fill, ring }: { more: number; size: number; fill: string; ring: string }) {
  const b = moreBadge(size);
  return (
    <View
      style={[
        styles.more,
        { top: -b.ring, right: -b.ring, padding: b.ring, borderRadius: b.height / 2 + b.ring, backgroundColor: ring },
      ]}
    >
      <View
        style={[
          styles.moreFill,
          {
            height: b.height,
            minWidth: b.minWidth,
            paddingHorizontal: b.padX,
            borderRadius: b.height / 2,
            backgroundColor: fill,
          },
        ]}
      >
        <Text variant="caption" tone="muted" style={[styles.count, { fontSize: b.font, lineHeight: b.height }]}>
          {`+${more}`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: "center", justifyContent: "center" },
  cell: { position: "absolute" },
  more: { position: "absolute" },
  moreFill: { alignItems: "center", justifyContent: "center" },
  count: { fontWeight: "600", fontVariant: ["tabular-nums"] },
});
