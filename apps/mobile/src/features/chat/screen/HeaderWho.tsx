import type { RosterMember } from "@agenteschat/client";
import { bodyTones, type Expression } from "@agenteschat/ui/agent/engine";
import { memo, type ReactNode, useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { AuraFace } from "@/agent/AuraFace";
import { LivePause } from "@/agent/live";
import { agentLayout } from "@/agent/poses";
import { Glass, haptics, motion, PressScale, SCREEN_X, Text, useReducedMotion, useTheme } from "@/ui";
import { rippleOf } from "@/ui/ripple";
import { AgentFace, Face } from "../../shared/Face";
import { agentLook } from "../../shared/logic";
import { useRowDirectory } from "../row-data";
import {
  BAR_ROW,
  BODY_BELOW_ROW,
  MEMBER_GAP,
  membersRow,
  moreLabel,
  NAME_PILL,
  TAP_HOLD_MS,
  tapFace,
} from "./who-logic";

const IOS = Platform.OS === "ios";

/**
 * The DM's agent on iOS's bar: its box, whose body (`agentLayout`: 86% of it, 74% with an accessory over it) stands
 * about as tall as the bar's row and a little more, its feet `BODY_BELOW_ROW` under the row on the name's pill. A
 * smaller one read lost between the bar's buttons, apart from its name.
 */
const BODY_BOX = 52;
/** A touch tilted, as a sticker set down by hand. */
const TILT = "-6deg";
/** The body's corner (the engine's `BODY_RADIUS`), for the shadow under it. */
const BODY_CORNER = 0.29;
/** The shadow's caster sits this far inside the body, so its edge never shows past a turned body's side. */
const CASTER_IN = 4;
/** A person's face on iOS's bar, in a DM: a tile as tall as the agent's body. */
const PERSON_FACE = 40;
/** The name pill's words grow with the text size this far at most: the pill's height is fixed. */
const NAME_MAX = 1.2;

/**
 * An agent's own body on iOS's bar over its DM's name (`NamePill`): unframed, turned a little so one side shows
 * (`gaze` "aside"), a touch tilted, over a soft shadow in its color, in its aura while it works. A tap plays with it:
 * it squashes under the finger with a light tick, and on release makes a face (`tapFace`, one after another) and looks
 * at whoever holds the phone, then rests again (`TAP_HOLD_MS`). With Reduce Motion only the face changes. What the
 * conversation is and what a tap on it opens are the name pill's: the body is left out of what a screen reader reads.
 */
export const DmBody = memo(function DmBody({
  agentId,
  busy,
  glowing,
  inView,
}: {
  agentId: string;
  /** At work here: it writes. */
  busy: boolean;
  /** Its aura: at work here or on any of its tasks (`HeaderPill`'s DM rule, ADR 0128). */
  glowing: boolean;
  /** The conversation shows: the body moves (the bar is drawn outside the screen's pause). */
  inView: boolean;
}) {
  const dir = useRowDirectory();
  const look = agentLook(dir.anyAgent(agentId));
  const reduced = useReducedMotion();
  const box = agentLayout(BODY_BOX, Boolean(look.accessory));
  const tone = bodyTones(look.color)[1] ?? "#000000";
  const [face, setFace] = useState<Expression | null>(null);
  const taps = useRef(0);
  const rest = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (rest.current) clearTimeout(rest.current);
    },
    [],
  );
  const squash = useSharedValue(0);
  const squashed = useAnimatedStyle(() => ({
    transform: [{ rotate: TILT }, { scaleX: 1 + 0.06 * squash.value }, { scaleY: 1 - 0.1 * squash.value }],
  }));
  const play = () => {
    setFace(tapFace(taps.current));
    taps.current += 1;
    haptics.selection();
    if (rest.current) clearTimeout(rest.current);
    rest.current = setTimeout(() => setFace(null), TAP_HOLD_MS);
  };
  const corner = box.inner * BODY_CORNER;
  return (
    <Pressable
      onPressIn={() => {
        haptics.light();
        if (!reduced) squash.value = withTiming(1, { duration: 90, easing: motion.easeOut });
      }}
      onPressOut={() => {
        squash.value = reduced ? 0 : withSpring(0, motion.pop);
      }}
      onPress={play}
      style={styles.bodyRow}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[styles.body, { marginBottom: -BODY_BELOW_ROW }, squashed]}>
        <View
          pointerEvents="none"
          style={[
            styles.caster,
            {
              left: box.x + CASTER_IN,
              top: box.y + CASTER_IN,
              width: box.inner - 2 * CASTER_IN,
              height: box.inner - 2 * CASTER_IN,
              borderRadius: corner,
              backgroundColor: tone,
              shadowColor: tone,
            },
          ]}
        />
        <View pointerEvents="none" style={[styles.layer, { left: box.x, top: box.y }]}>
          <AuraFace color={look.color} size={box.inner} on={glowing}>
            <View style={{ width: box.inner, height: box.inner }} />
          </AuraFace>
        </View>
        <LivePause paused={!inView}>
          <AgentFace
            agentId={agentId}
            size={BODY_BOX}
            framed={false}
            mode={busy ? "run" : "idle"}
            live={inView}
            aura={false}
            gaze={face ? "you" : "aside"}
            expression={face ?? undefined}
          />
        </LivePause>
      </Animated.View>
    </Pressable>
  );
});

/**
 * A person's face on iOS's bar over their DM's name, with their presence (ADR 0084); a tap does what the name's does.
 */
export const DmPersonFace = memo(function DmPersonFace({
  who,
  onPress,
}: {
  who: { type: string; id: string };
  onPress: () => void;
}) {
  const c = useTheme().colors;
  return (
    <Pressable
      onPress={onPress}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.person}
    >
      <Face who={who} size={PERSON_FACE} live={false} presence ring={c.bg} />
    </Pressable>
  );
});

/**
 * Who is in a channel: its first members (`membersRow`, three at most) side by side, `MEMBER_GAP` apart and never one
 * over another, so every face and letter reads, then a "+N" tile for the rest; people and agents in the one tile of the
 * app (30% corners), an agent's body filling its tile (its sky would stand it smaller than the people beside it), in
 * its aura while it works here. On iOS's bar over the channel's name, the tiles lifted off the glass by a soft shadow;
 * on Android's before "⋮", flat, its "+N" in the bar's tonal step (the sunken tone is the bar's own there). One press
 * for the row: it opens who is in it.
 */
export const MembersRow = memo(function MembersRow({
  roster,
  working,
  tile,
  label,
  onPress,
}: {
  roster: RosterMember[];
  /** The agents at work here. */
  working: ReadonlySet<string>;
  tile: number;
  label: string;
  onPress: () => void;
}) {
  const c = useTheme().colors;
  const { faces, more } = membersRow(roster);
  const corner = Math.round(tile * 0.3);
  const lifted = IOS ? [styles.lift, { borderRadius: corner, backgroundColor: c.bg }] : null;
  return (
    <Pressable
      onPress={onPress}
      // On iOS the name under it says the same and does the same: a screen reader reads that one.
      accessible={!IOS}
      accessibilityElementsHidden={IOS}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={rippleOf(c.ripple, { borderless: true })}
      hitSlop={6}
      style={styles.members}
    >
      {faces.map((member) => (
        <View key={`${member.type}:${member.id}`} style={lifted}>
          {member.type === "agent" ? (
            <BodyTile agentId={member.id} tile={tile} corner={corner} working={working.has(member.id)} />
          ) : (
            <Face who={member} size={tile} live={false} radius={corner} />
          )}
        </View>
      ))}
      {more > 0 ? (
        <View style={lifted}>
          <View
            style={[
              styles.more,
              { width: tile, height: tile, borderRadius: corner, backgroundColor: IOS ? c.sunken : c.tonal },
            ]}
          >
            <Text variant="label" tone="ink2" maxFontSizeMultiplier={1}>
              {moreLabel(more)}
            </Text>
          </View>
        </View>
      ) : null}
    </Pressable>
  );
});

/**
 * An agent in a members' tile: its body is the tile (the engine draws it at the bottom of its box, `agentLayout`, so
 * the box is grown and moved until the body fills the tile, and the tile's corner clips anything above it).
 */
function BodyTile({
  agentId,
  tile,
  corner,
  working,
}: {
  agentId: string;
  tile: number;
  corner: number;
  working: boolean;
}) {
  const dir = useRowDirectory();
  const look = agentLook(dir.anyAgent(agentId));
  // A whole box a little past the tile, so the body is drawn on whole points; the tile clips the point or so over.
  const box = Math.ceil(tile / agentLayout(1, Boolean(look.accessory)).inner);
  const inner = agentLayout(box, Boolean(look.accessory)).inner;
  const body = (
    <View style={{ width: tile, height: tile, borderRadius: corner, overflow: "hidden" }}>
      <View style={[styles.layer, { left: -(box - tile) / 2, top: -(box - inner) - (inner - tile) / 2 }]}>
        <AgentFace agentId={agentId} size={box} framed={false} live={false} aura={false} />
      </View>
    </View>
  );
  return working ? (
    <AuraFace color={look.color} size={tile}>
      {body}
    </AuraFace>
  ) : (
    body
  );
}

/**
 * The conversation's name under iOS's bar, its line after it in a quieter, smaller type ("# geral · 9 aqui", "Iara ·
 * Pesquisando na web"), in the bar's glass, in the middle of the screen: who it is with stands over it on the bar
 * (`DmBody`, `MembersRow`). It is the press: a tap opens what the conversation's pill opened, a hold the conversation
 * switcher. Its width is its words', set at once: a new step only changes its words, never springs a width. Reading
 * far up a DM (`hidden`), it fades out and the body stays.
 */
export function NamePill({
  mark,
  name,
  line,
  top,
  label,
  onPress,
  onHold,
  holdHint,
}: {
  /** Before the name: a channel's "#" or lock. */
  mark?: ReactNode;
  name: string;
  line: string | undefined;
  /** Where it stands: at the body's feet, under the bar's row (`nameTopOf`). */
  top: number;
  label: string;
  onPress: () => void;
  onHold?: (() => void) | undefined;
  holdHint?: string | undefined;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  // It stays while the conversation scrolls: the name is the screen's title.
  return (
    <View pointerEvents="box-none" style={[styles.nameSlot, { top }]}>
      <PressScale
        to={0.97}
        onPress={onPress}
        {...(onHold ? { delayLongPress: 300, onLongPress: onHold } : {})}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={holdHint}
        style={{ maxWidth: width - 2 * SCREEN_X }}
      >
        <Glass liquid intensity={70} style={[styles.name, { borderColor: colors.line2 }]}>
          {mark}
          <Text variant="callout" numberOfLines={1} maxFontSizeMultiplier={NAME_MAX} style={styles.nameWords}>
            {name}
            {line ? (
              <Text variant="subhead" tone="muted" maxFontSizeMultiplier={NAME_MAX} style={styles.nameLine}>
                {` · ${line}`}
              </Text>
            ) : null}
          </Text>
        </Glass>
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  // The squash and the tilt turn round its feet.
  // The bar lays its title out in its row: the body's box rises over the row's top and its feet stand under it.
  bodyRow: { width: BODY_BOX, height: BAR_ROW, justifyContent: "flex-end" },
  body: { width: BODY_BOX, height: BODY_BOX, transformOrigin: "50% 100%" },
  caster: { position: "absolute", shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 0, height: 6 } },
  layer: { position: "absolute" },
  person: { width: PERSON_FACE, height: PERSON_FACE },
  members: { flexDirection: "row", alignItems: "center", gap: MEMBER_GAP },
  // A tile off the glass: a hairline's worth of edge and a soft shadow under it.
  lift: {
    shadowColor: "#000000",
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 3 },
  },
  more: { alignItems: "center", justifyContent: "center" },
  nameSlot: { position: "absolute", left: 0, right: 0, alignItems: "center", zIndex: 2 },
  name: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: NAME_PILL.height,
    paddingHorizontal: 12,
    borderRadius: NAME_PILL.height / 2,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  nameWords: { flexShrink: 1, fontWeight: "600", lineHeight: 20 },
  nameLine: { fontSize: 14, lineHeight: 20, fontWeight: "400" },
});
