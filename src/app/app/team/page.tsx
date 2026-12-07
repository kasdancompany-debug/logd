import { getDb } from "@/db";
import { ActionForm } from "@/components/action-form";
import * as A from "@/app/actions/manage";
import { listCertifications, listTeam } from "@/lib/services/setup";
import { requireManagerActor } from "@/lib/server/session";
import { featuresFor, getBusiness } from "@/lib/services/billing";
import { Upsell } from "@/components/upsell";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const actor = await requireManagerActor();
  const d = await getDb();
  const [team, certs, business] = await Promise.all([listTeam(d, actor), listCertifications(d, actor), getBusiness(d, actor.businessId)]);
  const canCertify = featuresFor(business).certifications;
  const today = isoDateFromNow(0);
  const soon = isoDateFromNow(30);
  const isOwner = actor.role === "owner";

  return (
    <div className="space-y-8">
      <header>
        <p className="eyebrow">Team</p>
        <h1 className="display mt-1 text-4xl text-forest sm:text-5xl">Who&apos;s on the crew</h1>
        <p className="mt-1 text-sm text-muted">Staff sign in on the kitchen tablet with a PIN — no email or app download needed.</p>
      </header>

      <section className="card divide-y divide-cream-200">
        {team.map((u) => (
          <details key={u.id} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
              <span className={`grid h-10 w-10 place-items-center rounded-full text-sm font-semibold ${u.active ? "bg-lime text-forest" : "bg-cream-200 text-muted"}`}>
                {u.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block font-medium ${u.active ? "text-forest" : "text-muted line-through"}`}>{u.name}</span>
                <span className="text-xs text-muted">
                  <span className="capitalize">{u.role}</span>
                  {u.email ? ` · ${u.email}` : ""}
                  {u.hasPin ? " · PIN set" : " · no PIN"}
                </span>
              </span>
              <span className="text-sm text-muted group-open:hidden">Manage</span>
            </summary>
            <div className="flex flex-wrap items-end gap-4 border-t border-cream-200 bg-cream/50 p-4">
              <ActionForm action={A.setPinAction} resetOnSuccess className="flex items-end gap-2">
                <input type="hidden" name="userId" value={u.id} />
                <div>
                  <label className="label">New PIN</label>
                  <input name="pin" inputMode="numeric" pattern="\d{4,6}" maxLength={6} required className="field w-32 py-2" placeholder="4–6 digits" />
                </div>
                <button className="btn-primary py-2">Set PIN</button>
              </ActionForm>
              {isOwner && u.role !== "owner" && u.email && (
                <ActionForm action={A.setRoleAction} showSuccess={false}>
                  <input type="hidden" name="userId" value={u.id} />
                  <input type="hidden" name="role" value={u.role === "manager" ? "staff" : "manager"} />
                  <button className="btn-outline py-2">{u.role === "manager" ? "Make staff" : "Make manager"}</button>
                </ActionForm>
              )}
              {u.role !== "owner" && (isOwner || u.role === "staff") && (
                <ActionForm action={A.setActiveAction} showSuccess={false} confirm={u.active ? `Deactivate ${u.name}? Their past records are kept.` : undefined}>
                  <input type="hidden" name="userId" value={u.id} />
                  <input type="hidden" name="active" value={u.active ? "0" : "1"} />
                  <button className={u.active ? "btn-ghost py-2 text-alert" : "btn-outline py-2"}>{u.active ? "Deactivate" : "Reactivate"}</button>
                </ActionForm>
              )}
            </div>
          </details>
        ))}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold text-forest">Add a team member</h2>
          <p className="text-sm text-muted">Uses a PIN on the kitchen tablet and QR codes.</p>
          <ActionForm action={A.addStaffAction} resetOnSuccess className="mt-4 space-y-3">
            <input name="name" required placeholder="Name" className="field" autoComplete="off" />
            <input name="pin" required inputMode="numeric" pattern="\d{4,6}" maxLength={6} placeholder="PIN (4–6 digits)" className="field" autoComplete="off" />
            <button className="btn-primary">Add team member</button>
          </ActionForm>
        </section>
        {isOwner && (
          <section className="card p-5">
            <h2 className="font-semibold text-forest">Add a manager</h2>
            <p className="text-sm text-muted">Managers sign in here to edit setup, see records and get alerts.</p>
            <ActionForm action={A.addManagerAction} resetOnSuccess className="mt-4 space-y-3">
              <input name="name" required placeholder="Name" className="field" />
              <input name="email" type="email" required placeholder="Email" className="field" />
              <input name="password" type="password" minLength={8} required placeholder="Temporary password (8+ characters)" className="field" autoComplete="new-password" />
              <input name="pin" inputMode="numeric" pattern="\d{4,6}" maxLength={6} placeholder="Tablet PIN (optional)" className="field" />
              <button className="btn-primary">Add manager</button>
            </ActionForm>
          </section>
        )}
      </div>

      <section>
        <h2 className="mb-1 text-lg font-semibold text-forest">Certifications</h2>
        <p className="mb-3 text-sm text-muted">Food handler certificates and the like. Managers get an email 30 days and 7 days before expiry.</p>
        <div className="card divide-y divide-cream-200">
          {certs.length === 0 && <p className="p-4 text-sm text-muted">No certificates tracked yet.</p>}
          {certs.map(({ cert, userName }) => {
            const expired = cert.expiresOn && cert.expiresOn < today;
            const expiring = cert.expiresOn && !expired && cert.expiresOn <= soon;
            return (
              <div key={cert.id} className="flex items-center gap-3 p-4">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-forest">{cert.name}</span>
                  <span className="text-xs text-muted">{userName}</span>
                </span>
                <span className={`chip ${expired ? "bg-alert-soft text-alert" : expiring ? "bg-warn-soft text-warn" : "bg-cream-200 text-muted"}`}>
                  {cert.expiresOn ? `${expired ? "Expired" : "Expires"} ${cert.expiresOn}` : "No expiry"}
                </span>
                <ActionForm action={A.removeCertAction} showSuccess={false} confirm="Remove this certificate?">
                  <input type="hidden" name="id" value={cert.id} />
                  <button className="text-sm text-muted hover:text-alert" aria-label="Remove">
                    ✕
                  </button>
                </ActionForm>
              </div>
            );
          })}
          {!canCertify && <Upsell>Certification tracking and expiry reminders are part of the Professional plan.</Upsell>}
          {canCertify && (
          <ActionForm action={A.addCertAction} resetOnSuccess className="grid gap-2 p-4 sm:grid-cols-4">
            <select name="userId" required className="field py-2">
              {team
                .filter((u) => u.active)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </select>
            <input name="name" required placeholder="e.g. Food Handler Certificate" defaultValue="Food Handler Certificate" className="field py-2 sm:col-span-2" />
            <input name="expiresOn" type="date" className="field py-2" aria-label="Expiry date" />
            <button className="btn-primary py-2 sm:col-span-4 sm:justify-self-start">Add certificate</button>
          </ActionForm>
          )}
        </div>
      </section>
    </div>
  );
}

function isoDateFromNow(days: number) {
  return new Date(Date.now() + days * 86400_000).toISOString().slice(0, 10);
}
