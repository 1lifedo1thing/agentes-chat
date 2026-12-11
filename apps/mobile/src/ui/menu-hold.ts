/** Leave time for the scroll view to take a drag, well before iOS asks for the menu. */
const PREPARE_MS = 100;
const SLOP = 8;

type Touch = { nativeEvent: { pageX: number; pageY: number; touches: readonly unknown[] } };

/** Observe the touch without taking the responder from the list, a link, or the native menu itself. */
export function menuHold(prepare: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let x = 0;
  let y = 0;
  const cancel = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  return {
    onTouchStart({ nativeEvent: e }: Touch) {
      cancel();
      if (e.touches.length !== 1) return;
      x = e.pageX;
      y = e.pageY;
      timer = setTimeout(() => {
        timer = undefined;
        prepare();
      }, PREPARE_MS);
    },
    onTouchMove({ nativeEvent: e }: Touch) {
      if (timer !== undefined && (e.touches.length !== 1 || Math.hypot(e.pageX - x, e.pageY - y) > SLOP)) cancel();
    },
    onTouchEnd: cancel,
    onTouchCancel: cancel,
  };
}
