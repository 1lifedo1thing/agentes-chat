/** A pair's faces: each this share of the box, the second over the first. */
export const PAIR = 0.66;

/** Where a group's faces sit in its box (`GroupFace`). Pure, so its numbers are tested. */
export interface GroupCells {
  /** A face's side. */
  cell: number;
  /** Where each face sits (left, top), in order. */
  at: [number, number][];
  /** The ring around the face drawn over another (a pair's second), in what the box stands on; 0 for none. */
  ring: number;
}

/**
 * The cells of a group's face of `count` faces in a box of `size`: one fills it; two (or more, as only two are drawn)
 * overlap on a diagonal, each two thirds of the box, the first at its top-left and the second over it at its
 * bottom-right, ringed in the ground.
 */
export function groupCells(count: number, size: number): GroupCells {
  if (count <= 1) return { cell: size, at: [[0, 0]], ring: 0 };
  const cell = Math.round(size * PAIR);
  return {
    cell,
    at: [
      [0, 0],
      [size - cell, size - cell],
    ],
    ring: Math.max(1, Math.round(size / 20)),
  };
}

/**
 * A group's "+N" past the two faces it draws: a small pill on the box's free top-right corner, its type about a quarter
 * of the box, ringed in what the box stands on as the pair's second face is.
 */
export function moreBadge(size: number) {
  const font = Math.max(9, Math.round(size * 0.24));
  const height = Math.round(font * 1.45);
  return {
    font,
    height,
    minWidth: Math.round(font * 1.6),
    padX: Math.round(font * 0.4),
    ring: Math.max(1, Math.round(size / 20)),
  };
}

/**
 * Where cell `i` of a group's face stands in its box: a pair's second face with its ring's room around it, to be filled
 * with what the box stands on; the first at its place.
 */
export function cellPlace(g: GroupCells, i: number) {
  const [left, top] = g.at[i] ?? [0, 0];
  return i > 0 && g.ring > 0
    ? { left: left - g.ring, top: top - g.ring, padding: g.ring, borderRadius: g.cell * 0.3 + g.ring }
    : { left, top };
}
