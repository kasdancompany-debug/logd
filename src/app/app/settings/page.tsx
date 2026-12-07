import { getDb } from "@/db";
import { ActionForm } from "@/components/action-form";
import { deleteBusinessAction } from "@/app/actions/manage";
import { getBusiness } from "@/lib/services/billing";
import { recentAudit } from "@/lib/services/history";
import { requireManagerActor } from "@/lib/server/session";
import { PasswordForm } from "./password-form";
import { SmsForm } from "./sms-form";
import { Upsell } from "@/components/upsell";
import { featuresFor } from "@/lib/services/billing";
import { schema } from "@/db";
import { eq } from "drizzle-orm";

export const metadata = { title: "Settings & data" };

export default async function SettingsPage() {
  const actor = await requireManagerActor();
  const d = await getDb();
  const [business, audit, [me]] = await Promise.all([
    getBusiness(d, actor.businessId),
    recentAudit(d, actor, 50),
    d.select().from(schema.users).where(eq(schema.users.id, actor.userId)),
  ]);

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Settings</p>
        <h1 className="display mt-1 text-4xl text-forest sm:text-5xl">Your data</h1>
        <p className="mt-1 text-sm text-muted">It&apos;s yours. Take it with you any time.</p>
      </header>

      <section id="texts" className="card p-5">
        <h2 className="font-semibold text-forest">Text alerts</h2>
        <p className="mt-1 text-sm text-muted">Find out the moment something goes wrong — even when you&apos;re not on site.</p>
        {featuresFor(business).sms ? <SmsForm phone={me.phone} enabled={me.smsAlerts} /> : <div className="mt-4 overflow-hidden rounded-xl"><Upsell>Text alerts are part of the Professional plan.</Upsell></div>}
      </section>

      <section className="card p-5">
        <h2 className="font-semibold text-forest">Your password</h2>
        <PasswordForm />
      </section>

      <section className="card p-5">
        <h2 className="font-semibold text-forest">Export everything</h2>
        <p className="mt-1 text-sm text-muted">One JSON file with every location, checklist, reading, completion and audit entry.</p>
        <a href="/app/export" className="btn-primary mt-4">
          Download full export
        </a>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold text-forest">Activity log</h2>
        <p className="mt-1 text-sm text-muted">The last 50 changes across your business.</p>
        <ul className="mt-3 max-h-96 divide-y divide-cream-200 overflow-y-auto text-sm">
          {audit.map((a) => (
            <li key={a.id} className="flex gap-3 py-2">
              <span className="w-36 shrink-0 text-xs text-muted">{a.at.toLocaleString("en-CA", { dateStyle: "short", timeStyle: "short" })}</span>
              <span>
                <span className="font-medium text-forest">{a.actorName}</span> {a.action.replace("_", " ")} {a.entity}
                {a.data && typeof a.data === "object" && "name" in a.data ? ` "${String((a.data as { name: unknown }).name)}"` : ""}
                {a.data && typeof a.data === "object" && "label" in a.data ? ` "${String((a.data as { label: unknown }).label)}"` : ""}
                {a.data && typeof a.data === "object" && "unit" in a.data ? ` ${String((a.data as { unit: unknown }).unit)}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {actor.role === "owner" && (
        <section className="card border border-alert/30 p-5">
          <h2 className="font-semibold text-alert">Delete this account</h2>
          <p className="mt-1 text-sm text-muted">
            Permanently deletes {business.name}, every location and every record, and cancels your subscription. Download an export first. This cannot be undone.
          </p>
          <ActionForm action={deleteBusinessAction} className="mt-4 flex flex-wrap items-end gap-2" confirm="Permanently delete everything? This cannot be undone.">
            <div>
              <label className="label" htmlFor="confirm">
                Type <strong>{business.name}</strong> to confirm
              </label>
              <input id="confirm" name="confirm" required className="field" autoComplete="off" />
            </div>
            <button className="btn-danger">Delete everything</button>
          </ActionForm>
        </section>
      )}
    </div>
  );
}
