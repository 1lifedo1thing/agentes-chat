import { SignInCover } from "@/features/auth/SignInCover";
import { usePreviewLocale } from "@/features/preview/locale";
import { type TourStep, useTour } from "@/features/preview/tour";
import { router } from "@/ui/navigation";

const base = "/preview/sign-in";

/**
 * The walk: the first screen, the e-mail's step pushed over it, back, then the server menu's sheets (the app's own
 * route): "My server", and "Get your own server".
 */
const STEPS: TourStep[] = [
  { name: "cover", ms: 3000 },
  { name: "email", ms: 3500, run: () => router.push(`${base}/email` as never) },
  { name: "email-back", ms: 1500, quiet: true, run: () => router.back() },
  { name: "where", ms: 3500, run: () => router.push("/where" as never) },
  { name: "where-back", ms: 1500, quiet: true, run: () => router.back() },
  { name: "where-get", ms: 3500, run: () => router.push("/where?get=1" as never) },
  { name: "where-get-back", ms: 1500, quiet: true, run: () => router.back() },
  { name: "done", ms: 0 },
];

export default function PreviewSignInCover() {
  usePreviewLocale();
  useTour(STEPS);
  return <SignInCover />;
}
