import { AuthFlow } from "@/features/auth/AuthFlow";

/** "Continuar com e-mail", pushed over the first screen: the e-mail, then the one step the server says it needs. */
export default function SignInEmail() {
  return <AuthFlow start="in" pushed />;
}
