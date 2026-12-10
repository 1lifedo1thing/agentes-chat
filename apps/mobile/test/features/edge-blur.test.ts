import { describe, expect, test } from "bun:test";
import { EDGE_LAYERS, edgeWash } from "../../src/ui/edge-blur";

describe("the conversation's soft edge under the bar and the field", () => {
  test("the blur grows toward the edge: each layer reaches less far and blurs more, the widest across the band", () => {
    expect(EDGE_LAYERS[0]?.reach).toBe(1);
    for (let i = 1; i < EDGE_LAYERS.length; i++) {
      const before = EDGE_LAYERS[i - 1];
      const layer = EDGE_LAYERS[i];
      expect(layer?.reach).toBeLessThan(before?.reach ?? 0);
      expect(layer?.intensity).toBeGreaterThan(before?.intensity ?? 0);
    }
    // Light steps: no layer's cut is strong enough to read as a line under the wash.
    for (const layer of EDGE_LAYERS) expect(layer.intensity).toBeLessThanOrEqual(30);
  });

  test("the wash is strongest on the edge, still strong where it holds and gone at the band's far end", () => {
    const top = edgeWash("top", 0.4);
    expect(top.locations).toEqual([0, 0.4, 1]);
    expect(top.alphas[0]).toBeGreaterThan(top.alphas[1]);
    expect(top.alphas[1]).toBeGreaterThan(0.7);
    expect(top.alphas[2]).toBe(0);
    // The bottom is the same band upside down: the gradient still runs from the band's top.
    const bottom = edgeWash("bottom", 0.4);
    expect(bottom.locations).toEqual([0, 0.6, 1]);
    expect(bottom.alphas).toEqual([top.alphas[2], top.alphas[1], top.alphas[0]]);
  });

  test("a hold past the band never leaves the wash no room to fade out", () => {
    expect(edgeWash("top", 2).locations[1]).toBe(0.9);
    expect(edgeWash("top", -1).locations[1]).toBe(0);
  });
});
