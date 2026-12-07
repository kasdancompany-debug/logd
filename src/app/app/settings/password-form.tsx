"use client";

import { useActionState } from "react";
import { changePasswordAction } from "@/app/actions/auth";

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, undefined);
  return (
    <form action={action} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <div>
        <label className="label" htmlFor="current">
          Current password
        </label>
        <input id="current" name="current" type="password" required autoComplete="current-password" className="field" />
      </div>
      <div>
        <label className="label" htmlFor="next">
          New password
        </label>
        <input id="next" name="next" type="password" minLength={8} required autoComplete="new-password" className="field" />
      </div>
      <button className="btn-primary" disabled={pending}>
        {pending ? "Saving…" : "Change password"}
      </button>
      {state?.error && <p className="rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert sm:col-span-3">{state.error}</p>}
      {state?.values?.done && <p className="text-sm font-medium text-forest-500 sm:col-span-3">✓ Password changed</p>}
    </form>
  );
}
