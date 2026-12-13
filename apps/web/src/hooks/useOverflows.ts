import { type RefObject, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";

interface Entry {
  el: HTMLElement;
  over: number | undefined;
  under: number | undefined;
  cut: boolean;
  setCut: (next: boolean) => void;
}

/**
 * One shared ResizeObserver for every clipped message in the page: when a conversation opens with dozens of rows,
 * WebKit delivers them in one batch instead of firing 100 individual observers that each call `flushSync` and force
 * synchronous layout. All heights are read in a single read pass before any React state write runs.
 */
let sharedObserver: ResizeObserver | null = null;
const observed = new Map<Element, Entry>();
/** Maps an observed first-child element back to its parent `.msg-clip` box. */
const childToParent = new WeakMap<Element, HTMLElement>();

function getObserver(): ResizeObserver | null {
  if (typeof ResizeObserver === "undefined") return null;
  if (sharedObserver) return sharedObserver;
  sharedObserver = new ResizeObserver((entries) => {
    const dirty = new Set<Entry>();
    for (const entry of entries) {
      const direct = observed.get(entry.target);
      if (direct) dirty.add(direct);
      const parent = childToParent.get(entry.target);
      if (parent) {
        const p = observed.get(parent);
        if (p) dirty.add(p);
      }
    }
    if (dirty.size === 0) return;
    // Read phase: measure every dirty box before triggering any React commit or DOM mutation.
    const updates: Array<{ item: Entry; next: boolean }> = [];
    for (const item of dirty) {
      const height = item.el.scrollHeight;
      const limit = (item.cut ? item.under : item.over) ?? item.el.clientHeight;
      const next = height > limit + 1;
      if (next !== item.cut) updates.push({ item, next });
    }
    if (updates.length === 0) return;
    // Single synchronous commit only for rows whose clipped state actually changed, before this frame paints.
    flushSync(() => {
      for (const { item, next } of updates) {
        item.cut = next;
        item.setCut(next);
      }
    });
  });
  return sharedObserver;
}

/**
 * A box with a `max-height` holds more than it shows, at this width: measured when it lays out and again whenever its
 * content changes size (fonts, pictures, the page's width). While `active` is off (the box shows whole) it keeps its
 * last answer. With `over`, the answer is whether its content is taller than that instead: for a box whose
 * `max-height` depends on the answer, which would otherwise stay cut after its content shrank back under the limit.
 * Once cut, such a box shows whole again only under `under`: content near `over` at one width and under it at another
 * flipped it on every frame when cutting it took the conversation's scrollbar away and widened the column.
 */
export function useOverflows(box: RefObject<HTMLElement | null>, active = true, over?: number, under = over): boolean {
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !active) return;
    const item: Entry = { el, over, under, cut: false, setCut };
    const measure = () => {
      const height = el.scrollHeight;
      const next = height > ((item.cut ? under : over) ?? el.clientHeight) + 1;
      if (next !== item.cut) {
        item.cut = next;
        setCut(next);
      }
    };
    const ro = getObserver();
    if (!ro) {
      // No ResizeObserver (e.g. minimal DOM environment): measure once synchronously.
      if (el.checkVisibility?.({ contentVisibilityAuto: true }) !== false) measure();
      return;
    }
    // Let the shared batched ResizeObserver measure the whole newly mounted batch in one read pass
    // (avoiding per-row layout thrashing during mount), while still measuring immediately if already visible
    // and mounted individually.
    observed.set(el, item);
    ro.observe(el);
    const child = el.firstElementChild;
    if (child) {
      childToParent.set(child, el);
      ro.observe(child);
    }
    return () => {
      observed.delete(el);
      ro.unobserve(el);
      if (child) {
        childToParent.delete(child);
        ro.unobserve(child);
      }
    };
  }, [box, active, over, under]);
  return cut;
}
