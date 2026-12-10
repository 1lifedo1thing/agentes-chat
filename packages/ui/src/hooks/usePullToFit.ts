import { useCallback, useEffect, useRef, useState } from "react";
import { pullToFit } from "../floating";

/**
 * A floating layer that shows whole when the window holds it (`pullToFit`): one taller than the room on its side moves
 * over what it opens from by what it lacks, and scrolls only past the window's own height. `room` names the Radix
 * variable with that room (`--radix-popover-content-available-height`); `ref` goes on the content and `pull` comes off
 * its `sideOffset`. A resize of the window places it again from scratch.
 */
export function usePullToFit(room: string) {
  const [pull, setPull] = useState(0);
  const pulled = useRef({ now: 0, base: 0 });
  const watch = useRef<ResizeObserver | null>(null);
  const ref = useCallback(
    (el: HTMLElement | null) => {
      watch.current?.disconnect();
      watch.current = null;
      if (!el) {
        pulled.current.now = 0;
        setPull(0);
        return;
      }
      if (typeof ResizeObserver === "undefined") return;
      const check = () => {
        const now = Number.parseFloat(getComputedStyle(el).getPropertyValue(room));
        if (!pulled.current.now) pulled.current.base = now;
        // Measured without its scrollbar: the narrower rows wrap a line more than the layer shows once it fits.
        const was = el.style.overflowY;
        el.style.overflowY = "hidden";
        const scroll = el.scrollHeight;
        const client = el.clientHeight;
        el.style.overflowY = was;
        const want = pullToFit({
          scroll,
          client,
          height: el.offsetHeight,
          room: now,
          base: pulled.current.base,
          window: window.innerHeight,
        });
        if (want > pulled.current.now) {
          pulled.current.now = want;
          setPull(want);
        }
      };
      watch.current = new ResizeObserver(check);
      // Its rows too: words loading into a layer already at its cap grow what overflows, not the layer.
      for (const box of [el, ...el.querySelectorAll(":scope > *, :scope > * > *")]) watch.current.observe(box);
    },
    [room],
  );
  useEffect(() => {
    if (!pull) return;
    const again = () => {
      pulled.current.now = 0;
      setPull(0);
    };
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, [pull]);
  return { ref, pull };
}
