/**
 * Metro evaluates imports on first use. The app layout already loads ChatHeader and MessageRow after
 * launch, but the code inside them still runs for the first time on tap. Load those leaves one idle
 * turn at a time. No mounted route, requests, read receipts or preview to get in the way of a tap.
 */
export const prepareScreen = idleModules([
  () => require("./screen/pills"),
  () => require("./screen/HeaderWho"),
  () => require("./sheets"),
  () => require("./MessageMenu"),
  () => require("./MessageText"),
  () => require("./SwipeReply"),
]);

type Idle = (run: () => void) => () => void;

/** Cancel the next idle turn on blur. The next visit picks up at the first module still missing. */
export function idleModules(modules: readonly (() => void)[]) {
  let index = 0;
  return (idle: Idle) => {
    let cancel: (() => void) | undefined;
    const next = () => {
      if (index >= modules.length) return;
      cancel = idle(() => {
        const load = modules[index];
        if (!load) return;
        index++;
        load();
        next();
      });
    };
    next();
    return () => cancel?.();
  };
}
