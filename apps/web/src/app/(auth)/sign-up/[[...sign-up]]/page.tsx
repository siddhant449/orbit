import { SignUp } from "@clerk/nextjs";
import { AuthScreen } from "@/components/auth/auth-screen";
import { BRAND } from "@/lib/brand";
import { authAppearance } from "@/components/auth/clerk-appearance";

export const metadata = { title: "Create your account" };

export default function SignUpPage() {
  return (
    <AuthScreen title="Start writing." lead={`Create an account, then teach ${BRAND} how you write.`}>
      <SignUp appearance={authAppearance} />
    </AuthScreen>
  );
}
