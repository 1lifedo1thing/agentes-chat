import { expect, test } from "bun:test";
import { cellPlace, groupCells, moreBadge, PAIR } from "../src/features/shared/group-face";

test("two faces overlap, each two thirds of the box, the second at its bottom-right corner, ringed", () => {
  // A list's 40: two 26 faces, the second from 14; they share a 12 square, so no corner of the box stands empty.
  const pair = groupCells(2, 40);
  expect(pair.cell).toBe(Math.round(40 * PAIR));
  expect(pair.cell).toBe(26);
  expect(pair.at).toEqual([
    [0, 0],
    [14, 14],
  ]);
  expect(pair.at[1]?.[0]).toBeLessThan(pair.cell);
  expect(pair.ring).toBe(2);
  // The second face ends on the box's own corner, so the pair stands where one face of the box does.
  expect((pair.at[1]?.[0] ?? 0) + pair.cell).toBe(40);
});

test("one fills the box; three or more draw the first two as a pair", () => {
  expect(groupCells(1, 40)).toEqual({ cell: 40, at: [[0, 0]], ring: 0 });
  // Only two are drawn, so any more take the pair's cells: no two-by-two grid and no "+N" tile.
  expect(groupCells(3, 40)).toEqual(groupCells(2, 40));
  expect(groupCells(4, 36)).toEqual(groupCells(2, 36));
});

test("a small pill's pair keeps a ring of at least a point", () => {
  expect(groupCells(2, 18).ring).toBe(1);
  expect(groupCells(2, 32)).toEqual({
    cell: 21,
    at: [
      [0, 0],
      [11, 11],
    ],
    ring: 2,
  });
});

test("a pair's second face is ringed in what its row stands on", () => {
  const pair = groupCells(2, 40);
  expect(cellPlace(pair, 0)).toEqual({ left: 0, top: 0 });
  // The ring's room around the second cell: 2 out from its place, its corner the face's plus the ring.
  expect(cellPlace(pair, 1)).toEqual({ left: 12, top: 12, padding: 2, borderRadius: 26 * 0.3 + 2 });
});

test('past two, a small "+N" on the free corner, its type a quarter of the box, ringed like the pair', () => {
  // A list's 40: type 10 in a 15 pill, at least 16 wide, ringed 2 in the row's ground.
  expect(moreBadge(40)).toEqual({ font: 10, height: 15, minWidth: 16, padX: 4, ring: 2 });
  // Small boxes keep a 9-point floor (the bar's 32 at a quarter rounds to 8).
  expect(moreBadge(32).font).toBe(9);
  expect(moreBadge(30).ring).toBe(2);
  // Smaller than the face it sits on: it covers only the corner the pair leaves free.
  expect(moreBadge(40).height).toBeLessThan(groupCells(2, 40).cell);
});
