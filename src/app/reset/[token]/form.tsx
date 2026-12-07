"use client";

import { useActionState } from "react";
import Link from "next/link";
import { resetPasswordAction } from "@/app/actions/auth";

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <div>
        <label className="label" htmlFor="password">
          New password
        </label>
        <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" className="field" placeholder="At least 8 characters" />
      </div>
      {state?.error && (
        <p className="rounded-xl bg-alert-soft px-4 py-3 text-sm text-alert">
          {state.error}{" "}
          <Link href="/forgot" className="font-semibold underline">
            Get a new link
          </Link>
        </p>
      )}
      <button className="btn-primary w-full py-3.5" disabled={pending}>
        {pending ? "Saving…" : "Save and sign in"}
      </button>
    </form>
  );
}
