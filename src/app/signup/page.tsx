import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { getActor } from "@/lib/server/session";
import { TEMPLATES } from "@/lib/templates";
import { TRIAL_DAYS } from "@/lib/brand";
import { SignupForm } from "./form";

export const metadata = { title: "Start your free trial" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  if (await getActor()) redirect("/app");
  const { type } = await searchParams;
  return (
    <AuthShell
      title="Set up your kitchen"
      subtitle={`${TRIAL_DAYS} days free. No card needed. Your team can be logging by tomorrow morning.`}
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-forest underline-offset-4 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <SignupForm templates={TEMPLATES.map((t) => ({ id: t.id, name: t.name, blurb: t.blurb }))} initialTemplate={type} />
    </AuthShell>
  );
}
