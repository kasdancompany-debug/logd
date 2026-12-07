import { ActionForm } from "@/components/action-form";
import { setSmsAction, testSmsAction } from "@/app/actions/manage";

export function SmsForm({ phone, enabled }: { phone: string | null; enabled: boolean }) {
  return (
    <div className="mt-4 space-y-3">
      <ActionForm action={setSmsAction} className="flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="phone">
            Your mobile number
          </label>
          <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={phone ?? ""} className="field" placeholder="416-555-0123" />
        </div>
        <label className="flex items-center gap-2 pb-3 text-sm text-forest">
          <input type="checkbox" name="enabled" defaultChecked={enabled} className="h-5 w-5 accent-forest" />
          Text me about problems
        </label>
        <button className="btn-primary">Save</button>
      </ActionForm>
      {enabled && phone && (
        <ActionForm action={testSmsAction}>
          <button className="text-sm font-medium text-forest-500 underline underline-offset-4">Send me a test text</button>
        </ActionForm>
      )}
      <p className="text-xs text-muted">
        You&apos;ll get a text when a fridge reads out of range, a check or checklist is missed, or a cooling batch is too slow. Each problem is texted once. Reply STOP
        any time.
      </p>
    </div>
  );
}
