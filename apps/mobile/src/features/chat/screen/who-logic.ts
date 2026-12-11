import type { Expression } from "@agenteschat/ui/agent/engine";

/**
 * The conversation's header on the phone: who it is with on top (a DM's agent, its own body; a channel's members), its
 * name and its line in a pill under it. Its decisions as values, so they are tested without the screen.
 */

/** The most members a channel's header shows; the rest are one "+N" tile. */
export const MEMBERS_SHOWN = 3;

/** A member's tile in a channel's header: on iOS's bar over the name, on Android's before "⋮" (its 48 row). */
export const MEMBER_TILE = { ios: 34, android: 28 } as const;

/** Between two members' tiles: apart, never one over another, so every face and letter reads whole. */
export const MEMBER_GAP = 4;

/** Who a channel's header shows (the first `shown`, in the roster's order) and how many more are in it. */
export function membersRow<T>(roster: readonly T[], shown = MEMBERS_SHOWN): { faces: T[]; more: number } {
  const faces = roster.slice(0, Math.max(0, shown));
  return { faces, more: roster.length - faces.length };
}

/** How wide the members' row is: its faces and the "+N" tile, `gap` apart. */
export function membersWidth(faces: number, more: number, tile: number, gap = MEMBER_GAP): number {
  const tiles = faces + (more > 0 ? 1 : 0);
  return tiles > 0 ? tiles * tile + (tiles - 1) * gap : 0;
}

/** What the "+N" tile says. */
export const moreLabel = (more: number) => `+${more}`;

/** The faces an agent makes, one per tap, when its body in its DM's header is tapped. */
export const TAP_FACES: readonly Expression[] = ["happy", "wink", "heart", "surprised"];

/** The face for a body's `tap`th tap (from 0): round and round the list. */
export function tapFace(tap: number): Expression {
  const n = TAP_FACES.length;
  return TAP_FACES[((Math.trunc(tap) % n) + n) % n] ?? "happy";
}

/** How long a tapped agent holds its face, looking at you, before it rests again. */
export const TAP_HOLD_MS = 1300;

/**
 * The pill with the name under iOS's bar: as tall as a bar's small control, 4 under the bar. The conversation keeps
 * this much more room under the bar (`HEADER_NAME_DROP`), so its first message and the floating day start below it.
 */
export const NAME_PILL = { height: 32, gap: 4 } as const;
export const HEADER_NAME_DROP = NAME_PILL.gap + NAME_PILL.height;
