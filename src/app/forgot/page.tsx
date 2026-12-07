import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { ForgotForm } from "./form";

export const metadata = { title: "Reset your password" };

export default function ForgotPage() {
  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your email and we'll send you a link to choose a new one."
      footer={
        <Link href="/login" className="font-semibold text-forest underline-offset-4 hover:underline">
          ← Back to sign in
        </Link>
      }
    >
      <ForgotForm />
    </AuthShell>
  );
}
