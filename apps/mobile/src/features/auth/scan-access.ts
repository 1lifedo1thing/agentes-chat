export type ScanAccess = "loading" | "allow" | "settings" | "camera" | "retry";

/** The scanner also opens directly from the sign-in menu, without an address screen underneath. */
export const scanAddressRoute = (path: string) => (path === "/me/scan" ? "/me/team-server" : "/server");

/**
 * A stalled native permission check must still leave a way to connect. A slow answer is
 * useful until another check starts (for example on return from Settings) or we leave.
 * A timeout says nothing about whether the camera is allowed.
 */
export function checkScanAccess(
  read: () => Promise<{ granted: boolean; canAskAgain: boolean }>,
  show: (access: ScanAccess) => void,
  waitMs = 2000,
) {
  let active = true;
  const timer = setTimeout(() => show("retry"), waitMs);
  const finish = (access: ScanAccess) => {
    clearTimeout(timer);
    if (active) show(access);
  };
  void read().then(
    (answer) => finish(answer.granted ? "camera" : answer.canAskAgain ? "allow" : "settings"),
    () => finish("retry"),
  );
  return () => {
    active = false;
    clearTimeout(timer);
  };
}
