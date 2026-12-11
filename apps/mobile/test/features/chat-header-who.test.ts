import { describe, expect, test } from "bun:test";
import {
  HEADER_NAME_DROP,
  MEMBER_GAP,
  MEMBER_TILE,
  MEMBERS_SHOWN,
  membersRow,
  membersWidth,
  moreLabel,
  NAME_PILL,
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

test("the name under iOS's bar: the conversation keeps its height and the gap above it", () => {
  expect(NAME_PILL).toEqual({ height: 32, gap: 4 });
  expect(HEADER_NAME_DROP).toBe(36);
});
