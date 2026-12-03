"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { signupAction } from "@/app/actions/auth";

export function SignupForm({ templates, initialTemplate }: { templates: { id: string; name: string; blurb: string }[]; initialTemplate?: string }) {
  const [state, action, pending] = useActionState(signupAction, undefined);
  const tz = useSyncExternalStore(noop, detectTimeZone, () => "America/Toronto");
  const [template, setTemplate] = useState(state?.values?.templateId || (templates.some((t) => t.id === initialTemplate) ? initialTemplate! : templates[0].id));
  const v = state?.values ?? {};

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="timezone" value={tz} />
      <input type="hidden" name="templateId" value={template} />

      <fieldset>
        <legend className="label">What kind of place is it?</legend>
        <div className="grid grid-cols-2 gap-2">
          {templates.map((t) => (
            <button
              type="button"
              key={t.id}
              onClick={() => setTemplate(t.id)}
              className={`rounded-xl border-2 px-3 py-3 text-left transition ${template === t.id ? "border-forest bg-lime-300" : "border-cream-300 bg-white hover:border-forest-500"}`}
              aria-pressed={template === t.id}
            >
              <span className="block text-sm font-semibold text-forest">{t.name}</span>
              <span className="block text-xs text-muted">{t.blurb}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">We&apos;ll pre-fill fridges, checklists and cleaning tasks. You can change everything.</p>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="businessName">
            Business name
          </label>
          <input id="businessName" name="businessName" required defaultValue={v.businessName} className="field" placeholder="Kasdan Co." />
        </div>
        <div>
          <label className="label" htmlFor="locationName">
            Location name <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id="locationName" name="locationName" defaultValue={v.locationName} className="field" placeholder="Main Street" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="ownerName">
          Your name
        </label>
        <input id="ownerName" name="ownerName" required autoComplete="name" defaultValue={v.ownerName} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input id="email" name="email" type="email" required autoComplete="email" defaultValue={v.email} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="password">
          Password
        </label>
        <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="field" placeholder="At least 8 characters" />
      </div>

      {state?.error && <p className="rounded-xl bg-alert-soft px-4 py-3 text-sm text-alert">{state.error}</p>}

      <button className="btn-primary w-full py-3.5" disabled={pending}>
        {pending ? "Setting up your kitchen…" : "Create my workspace"}
      </button>
      <p className="text-center text-xs text-muted">
        By continuing you agree to the{" "}
        <Link href="/terms" className="underline">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline">
          Privacy Policy
        </Link>
        . Time zone detected: {tz}.
      </p>
    </form>
  );
}

const noop = () => () => {};

function detectTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Toronto";
  } catch {
    return "America/Toronto";
  }
}
