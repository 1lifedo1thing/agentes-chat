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

/** iOS's bar row under the status bar: its buttons and its title (who the conversation is with) stand in it. */
export const BAR_ROW = 44;

/**
 * The DM's agent stands this far below the bar's row (its box overflows the row), so its feet meet the name's pill.
 */
export const BODY_BELOW_ROW = 4;

/**
 * The pill with the name under who it is with: as tall as a bar's small control, and `below` from the conversation's
 * first line.
 */
export const NAME_PILL = { height: 32, below: 8 } as const;

/**
 * Where the name's pill stands, from the screen's top: under the bar's row, at the body's feet (a channel's members,
 * shorter, stand 8 or so above it). Measured from the status bar, not from the bar's height: iOS's bar is taller than
 * its row, and a pill under all of it stood apart from the body.
 */
export const nameTopOf = (statusBar: number) => statusBar + BAR_ROW + BODY_BELOW_ROW;

/** How much more room than the bar's the conversation keeps on top, so it starts under the name's pill. */
export const nameDropOf = (statusBar: number, barHeight: number) =>
  Math.max(0, nameTopOf(statusBar) + NAME_PILL.height + NAME_PILL.below - barHeight);
