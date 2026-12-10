import { expect, test } from "bun:test";
import { groupCells, PAIR } from "../src/features/shared/group-face";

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

test("one fills the box; three and four keep the two-by-two grid with no ring", () => {
  expect(groupCells(1, 40)).toEqual({ cell: 40, at: [[0, 0]], ring: 0 });
  const three = groupCells(3, 40);
  expect(three.cell).toBe(19);
  expect(three.at).toEqual([
    [0, 0],
    [21, 0],
    [10.5, 21],
  ]);
  expect(three.ring).toBe(0);
  const four = groupCells(4, 36);
  expect(four.cell).toBe(17);
  expect(four.at).toEqual([
    [0, 0],
    [19, 0],
    [0, 19],
    [19, 19],
  ]);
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
