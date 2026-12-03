"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { ActionState } from "@/app/actions/manage";

/**
 * A form bound to a server action with inline feedback.
 * Unlike a bare <form action>, inputs are kept when the server returns an error.
 */
export function ActionForm({
  action,
  children,
  className = "",
  resetOnSuccess = false,
  confirm,
  showSuccess = true,
}: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  confirm?: string;
  showSuccess?: boolean;
}) {
  const [state, setState] = useState<ActionState>();
  const [pending, startTransition] = useTransition();

  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const form = e.currentTarget;
        const data = new FormData(form, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(async () => {
          const result = await action(state, data);
          setState(result);
          if (result?.ok && resetOnSuccess) form.reset();
        });
      }}
    >
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {state?.error && <p className="mt-2 w-full rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">{state.error}</p>}
      {showSuccess && state?.ok && state.message && <p className="mt-2 w-full text-sm font-medium text-forest-500">✓ {state.message}</p>}
    </form>
  );
}
