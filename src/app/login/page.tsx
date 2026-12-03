import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { getActor } from "@/lib/server/session";
import { LoginForm } from "./form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ staff?: string }> }) {
  if (await getActor()) redirect("/app");
  const { staff } = await searchParams;
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Owners and managers sign in here."
      footer={
        <>
          New here?{" "}
          <Link href="/signup" className="font-semibold text-forest underline-offset-4 hover:underline">
            Start your free trial
          </Link>
          <p className="mt-3">Team members: use your PIN on the kitchen tablet, or scan a station QR code.</p>
        </>
      }
    >
      {staff && <p className="mb-4 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">That account signs in with a PIN on the kitchen tablet.</p>}
      <LoginForm />
    </AuthShell>
  );
}
