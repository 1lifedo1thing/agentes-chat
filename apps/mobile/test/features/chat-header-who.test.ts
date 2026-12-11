import { describe, expect, test } from "bun:test";
import {
  BAR_ROW,
  BODY_BELOW_ROW,
  MEMBER_GAP,
  MEMBER_TILE,
  MEMBERS_SHOWN,
  membersRow,
  membersWidth,
  moreLabel,
  NAME_PILL,
  nameDropOf,
  nameTopOf,
  TAP_FACES,
  TAP_HOLD_MS,
  tapFace,
} from "../../src/features/chat/screen/who-logic";

/*
 * The conversation's header on the phone: who it is with over its name. A channel shows its first members and "+N" for
 * the rest; a DM's agent plays when tapped; the name hangs under iOS's bar and the conversation starts below it.
 */
describe("a channel's members in its header", () => {
  const roster = ["agent", "p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"];

  test("three faces at most, the rest one '+N' tile", () => {
    expect(MEMBERS_SHOWN).toBe(3);
    expect(membersRow(roster)).toEqual({ faces: ["agent", "p1", "p2"], more: 6 });
    expect(moreLabel(membersRow(roster).more)).toBe("+6");
    // A small channel shows everyone and no "+N".
    expect(membersRow(["agent", "p1"])).toEqual({ faces: ["agent", "p1"], more: 0 });
    expect(membersRow([])).toEqual({ faces: [], more: 0 });
  });

  test("the tiles stand apart, never over each other: the row is its tiles and the gaps between them", () => {
    expect(MEMBER_GAP).toBeGreaterThan(0);
    // iOS: three faces and "+6", 34 each, 4 apart.
    expect(membersWidth(3, 6, MEMBER_TILE.ios)).toBe(4 * 34 + 3 * 4);
    // Android's smaller tiles before "⋮"; two members and no "+N".
    expect(membersWidth(2, 0, MEMBER_TILE.android)).toBe(2 * 28 + 4);
    expect(membersWidth(0, 0, MEMBER_TILE.ios)).toBe(0);
  });
});

describe("a DM's agent when its body is tapped", () => {
  test("a face per tap, one after another and round again, held a moment", () => {
    expect(TAP_FACES).toEqual(["happy", "wink", "heart", "surprised"]);
    expect([0, 1, 2, 3, 4, 5].map(tapFace)).toEqual(["happy", "wink", "heart", "surprised", "happy", "wink"]);
    expect(tapFace(-1)).toBe("surprised");
    expect(TAP_HOLD_MS).toBeGreaterThanOrEqual(1000);
    expect(TAP_HOLD_MS).toBeLessThanOrEqual(2000);
  });
});

describe("the name under iOS's bar", () => {
  test("it stands at the body's feet, under the bar's row, whatever the bar's own height", () => {
    // A phone with a 59 status bar: the row is 59 to 103, the body's feet at 107, the pill from there.
    expect(nameTopOf(59)).toBe(59 + BAR_ROW + BODY_BELOW_ROW);
    expect(nameTopOf(59)).toBe(107);
    expect(nameTopOf(0)).toBe(48);
  });

  test("the conversation starts under it, and never above the bar", () => {
    // iOS's bar is 54 under a 59 status bar: the pill ends at 139, the first line 8 under it.
    expect(nameDropOf(59, 113)).toBe(107 + 32 + 8 - 113);
    expect(nameTopOf(59) + NAME_PILL.height + NAME_PILL.below).toBe(113 + nameDropOf(59, 113));
    expect(nameDropOf(59, 400)).toBe(0);
  });
});
