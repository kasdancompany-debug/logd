"use client";

import { useActionState } from "react";
import { forgotPasswordAction } from "@/app/actions/auth";

export function ForgotForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, undefined);
  if (state?.values?.sent) {
    return (
      <p className="rounded-2xl bg-lime-300 px-4 py-4 text-sm text-forest">
        If an account exists for <strong>{state.values.email}</strong>, a reset link is on its way. It expires in 1 hour — check your spam folder too.
      </p>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input id="email" name="email" type="email" autoComplete="email" required defaultValue={state?.values?.email} className="field" />
      </div>
      {state?.error && <p className="rounded-xl bg-alert-soft px-4 py-3 text-sm text-alert">{state.error}</p>}
      <button className="btn-primary w-full py-3.5" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}
