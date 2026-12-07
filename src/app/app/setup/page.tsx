import Link from "next/link";
import { getDb } from "@/db";
import { ActionForm } from "@/components/action-form";
import { CopyButton } from "@/components/copy-button";
import * as A from "@/app/actions/manage";
import { listChecklists, listLocations, listStations, listUnits } from "@/lib/services/setup";
import { ownedLocation } from "@/lib/services/core";
import { featuresFor, getBusiness } from "@/lib/services/billing";
import { Upsell } from "@/components/upsell";
import { currentLocationId, requireManagerActor } from "@/lib/server/session";
import { kioskUrl, qrSvg } from "@/lib/server/qr";
import { TEMPLATES } from "@/lib/templates";

export const metadata = { title: "Setup" };

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TIMEZONES = [
  "America/St_Johns",
  "America/Halifax",
  "America/Toronto",
  "America/Winnipeg",
  "America/Regina",
  "America/Edmonton",
  "America/Vancouver",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Phoenix",
  "America/Los_Angeles",
  "Europe/London",
];

export default async function SetupPage() {
  const actor = await requireManagerActor();
  const d = await getDb();
  const locationId = await currentLocationId(actor);
  const [location, units, lists, stations, locations, business] = await Promise.all([
    ownedLocation(d, actor, locationId),
    listUnits(d, actor, locationId),
    listChecklists(d, actor, locationId),
    listStations(d, actor, locationId),
    listLocations(d, actor),
    getBusiness(d, actor.businessId),
  ]);
  const features = featuresFor(business);
  const kiosk = kioskUrl(location.kioskToken);
  const kioskQr = await qrSvg(kiosk);
  const tzs = TIMEZONES.includes(location.timezone) ? TIMEZONES : [location.timezone, ...TIMEZONES];

  return (
    <div className="space-y-8">
      <header>
        <p className="eyebrow">Setup</p>
        <h1 className="display mt-1 text-4xl text-forest sm:text-5xl">{location.name}</h1>
        <p className="mt-1 text-sm text-muted">Changes apply from now on. Past records are never rewritten.</p>
      </header>

      {/* Kitchen tablet */}
      <section id="tablet" className="card grid gap-5 p-5 sm:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-forest">Kitchen tablet</h2>
          <p className="mt-1 text-sm text-muted">
            Open this link on the shared kitchen tablet or phone and add it to the home screen. Staff tap their name, enter their PIN, and log. It signs them out
            after 15 minutes of inactivity.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <code className="min-w-0 max-w-full flex-1 basis-full truncate rounded-lg bg-cream px-3 py-2 text-xs text-forest">{kiosk}</code>
            <CopyButton text={kiosk} />
            <a href={kiosk} target="_blank" className="btn-outline py-2">
              Open
            </a>
          </div>
          <ActionForm action={A.rotateKioskAction} confirm="Create a new link? The current tablet will need the new link." className="mt-3">
            <input type="hidden" name="id" value={location.id} />
            <button className="text-xs font-medium text-muted underline underline-offset-4">Lost a tablet? Replace this link</button>
          </ActionForm>
        </div>
        <div className="mx-auto w-36 rounded-xl bg-white p-2 ring-1 ring-cream-200" dangerouslySetInnerHTML={{ __html: kioskQr }} />
      </section>

      {/* Equipment */}
      <section>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <h2 className="text-lg font-semibold text-forest">Temperature equipment</h2>
            <p className="text-sm text-muted">Ranges are starting points — confirm them with your local public health unit.</p>
          </div>
        </div>
        <div className="space-y-2">
          {units.map((u) => (
            <details key={u.id} className="card group">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-cream text-xs font-bold uppercase text-forest">{u.kind.slice(0, 2)}</span>
                <span className="flex-1">
                  <span className="block font-medium text-forest">{u.name}</span>
                  <span className="text-xs text-muted">
                    {u.minC ?? "—"}°C to {u.maxC ?? "—"}°C · checks at {u.checkTimes.join(", ")}
                  </span>
                </span>
                <span className="text-sm text-muted group-open:hidden">Edit</span>
              </summary>
              <div className="border-t border-cream-200 p-4">
                <UnitForm locationId={location.id} unit={u} stations={stations} />
                <ActionForm action={A.archiveUnitAction} confirm={`Remove ${u.name}? Past readings are kept.`} className="mt-3">
                  <input type="hidden" name="id" value={u.id} />
                  <button className="text-sm font-medium text-alert">Remove this unit</button>
                </ActionForm>
              </div>
            </details>
          ))}
          <details className="card">
            <summary className="cursor-pointer list-none p-4 font-semibold text-forest">+ Add equipment</summary>
            <div className="border-t border-cream-200 p-4">
              <UnitForm locationId={location.id} stations={stations} />
            </div>
          </details>
        </div>
      </section>

      {/* Checklists */}
      <section>
        <h2 className="mb-3 text-lg font-semibold text-forest">Checklists &amp; schedules</h2>
        <div className="space-y-2">
          {lists.map((l) => (
            <details key={l.id} className="card group">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
                <span className="flex-1">
                  <span className="block font-medium text-forest">{l.name}</span>
                  <span className="text-xs capitalize text-muted">
                    {l.frequency}
                    {l.frequency === "weekly" && l.dueDay ? ` · ${DAYS[l.dueDay - 1]}` : ""}
                    {l.frequency === "monthly" && l.dueDay ? ` · day ${l.dueDay}` : ""} · due {l.dueTime} · {l.items.length} tasks
                  </span>
                </span>
                <span className="text-sm text-muted group-open:hidden">Edit</span>
              </summary>
              <div className="space-y-5 border-t border-cream-200 p-4">
                <ChecklistForm locationId={location.id} list={l} stations={stations} />
                <div>
                  <p className="label">Tasks</p>
                  <ul className="space-y-2">
                    {l.items.map((i, idx) => (
                      <li key={i.id} className="flex items-start gap-2 rounded-xl bg-cream p-2">
                        <ActionForm action={A.updateItemAction} className="flex flex-1 flex-wrap items-center gap-2" showSuccess={false}>
                          <input type="hidden" name="id" value={i.id} />
                          <input name="label" defaultValue={i.label} className="field min-w-0 flex-1 py-2 text-sm" aria-label="Task" />
                          <label className="flex items-center gap-1 text-xs text-muted">
                            <input type="checkbox" name="requiresPhoto" defaultChecked={i.requiresPhoto} /> Photo
                          </label>
                          <button className="btn-outline px-3 py-2 text-xs">Save</button>
                        </ActionForm>
                        <div className="flex">
                          <ActionForm action={A.moveItemAction} showSuccess={false}>
                            <input type="hidden" name="id" value={i.id} />
                            <input type="hidden" name="dir" value="up" />
                            <button disabled={idx === 0} className="rounded-lg px-2 py-2 text-muted hover:bg-cream-200 disabled:opacity-30" aria-label="Move up">
                              ↑
                            </button>
                          </ActionForm>
                          <ActionForm action={A.archiveItemAction} showSuccess={false}>
                            <input type="hidden" name="id" value={i.id} />
                            <button className="rounded-lg px-2 py-2 text-muted hover:bg-cream-200 hover:text-alert" aria-label="Remove task">
                              ✕
                            </button>
                          </ActionForm>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <ActionForm action={A.addItemAction} resetOnSuccess className="mt-2 flex flex-wrap items-center gap-2" showSuccess={false}>
                    <input type="hidden" name="checklistId" value={l.id} />
                    <input name="label" placeholder="Add a task…" className="field min-w-0 flex-1 py-2 text-sm" required />
                    <label className="flex items-center gap-1 text-xs text-muted">
                      <input type="checkbox" name="requiresPhoto" /> Photo
                    </label>
                    <button className="btn-primary px-4 py-2 text-xs">Add</button>
                  </ActionForm>
                </div>
                <ActionForm action={A.archiveChecklistAction} confirm={`Remove "${l.name}"? Past records are kept.`}>
                  <input type="hidden" name="id" value={l.id} />
                  <button className="text-sm font-medium text-alert">Remove this checklist</button>
                </ActionForm>
              </div>
            </details>
          ))}
          <details className="card">
            <summary className="cursor-pointer list-none p-4 font-semibold text-forest">+ Add a checklist</summary>
            <div className="border-t border-cream-200 p-4">
              <ChecklistForm locationId={location.id} stations={stations} />
            </div>
          </details>
        </div>
      </section>

      {/* Stations */}
      <section id="stations">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-forest">QR stations</h2>
            <p className="text-sm text-muted">A QR code on a fridge or station opens just its tasks. Assign equipment and checklists to a station above.</p>
          </div>
          {stations.length > 0 && (
            <Link href="/app/setup/qr" className="btn-outline py-2">
              Print QR codes
            </Link>
          )}
        </div>
        <div className="card divide-y divide-cream-200">
          {stations.map((s) => (
            <div key={s.id} className="flex items-center gap-3 p-4">
              <span className="flex-1 font-medium text-forest">{s.name}</span>
              <span className="text-xs text-muted">
                {units.filter((u) => u.stationId === s.id).length} units · {lists.filter((l) => l.stationId === s.id).length} lists
              </span>
              <ActionForm action={A.removeStationAction} confirm={`Remove ${s.name}? Its printed QR code will stop working.`} showSuccess={false}>
                <input type="hidden" name="id" value={s.id} />
                <button className="text-sm text-muted hover:text-alert">Remove</button>
              </ActionForm>
            </div>
          ))}
          {features.qrStations ? (
            <ActionForm action={A.addStationAction} resetOnSuccess className="flex gap-2 p-4" showSuccess={false}>
              <input type="hidden" name="locationId" value={location.id} />
              <input name="name" required placeholder="e.g. Espresso bar, Walk-in, Fryer" className="field py-2" />
              <button className="btn-primary py-2">Add</button>
            </ActionForm>
          ) : (
            <Upsell>QR stations are part of the Professional plan.</Upsell>
          )}
        </div>
      </section>

      {/* Location */}
      <section className="card p-5">
        <h2 className="text-lg font-semibold text-forest">Location details</h2>
        <ActionForm action={A.updateLocationAction} className="mt-4 space-y-4">
          <input type="hidden" name="id" value={location.id} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Name</label>
              <input name="name" defaultValue={location.name} className="field" required />
            </div>
            <div>
              <label className="label">Time zone</label>
              <select name="timezone" defaultValue={location.timezone} className="field">
                {tzs.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>
          <fieldset>
            <legend className="label">Open days (daily checklists only appear on these days)</legend>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((day, i) => (
                <label key={day} className="flex cursor-pointer items-center gap-2 rounded-full border border-cream-300 bg-white px-3 py-2 text-sm has-[:checked]:border-forest has-[:checked]:bg-lime-300">
                  <input type="checkbox" name="openDays" value={i + 1} defaultChecked={location.openDays.includes(String(i + 1))} className="accent-forest" />
                  {day}
                </label>
              ))}
            </div>
          </fieldset>
          <button className="btn-primary">Save location</button>
        </ActionForm>
      </section>

      {actor.role === "owner" && (
        <section className="card p-5">
          <h2 className="text-lg font-semibold text-forest">Add another location</h2>
          <p className="text-sm text-muted">
            You have {locations.length}. Each location has its own equipment, checklists and kitchen link.
            {business.subscriptionStatus === "active" && business.plan !== "multi" ? " Your subscription is billed per location and will update automatically (prorated)." : ""}
            {features.maxLocations ? ` Your plan includes up to ${features.maxLocations}.` : ""}
          </p>
          <ActionForm action={A.addLocationAction} resetOnSuccess className="mt-4 grid gap-3 sm:grid-cols-4">
            <input name="name" required placeholder="Location name" className="field sm:col-span-2" />
            <select name="timezone" defaultValue={location.timezone} className="field">
              {tzs.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select name="templateId" className="field">
              {TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
              <option value="">Start empty</option>
            </select>
            <button className="btn-primary sm:col-span-4 sm:justify-self-start">Add location</button>
          </ActionForm>
        </section>
      )}
    </div>
  );
}

type Station = { id: string; name: string };

function StationSelect({ stations, value }: { stations: Station[]; value?: string | null }) {
  return (
    <div>
      <label className="label">QR station</label>
      <select name="stationId" defaultValue={value ?? ""} className="field">
        <option value="">None</option>
        {stations.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function UnitForm({
  locationId,
  unit,
  stations,
}: {
  locationId: string;
  unit?: { id: string; name: string; kind: string; minC: number | null; maxC: number | null; checkTimes: string[]; stationId: string | null };
  stations: Station[];
}) {
  return (
    <ActionForm action={A.saveUnitAction} resetOnSuccess={!unit} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="locationId" value={locationId} />
      {unit && <input type="hidden" name="id" value={unit.id} />}
      <div>
        <label className="label">Name</label>
        <input name="name" required defaultValue={unit?.name} className="field" placeholder="Milk fridge" />
      </div>
      <div>
        <label className="label">Type</label>
        <select name="kind" defaultValue={unit?.kind ?? "fridge"} className="field">
          <option value="fridge">Fridge (0 to 4°C)</option>
          <option value="freezer">Freezer (≤ −18°C)</option>
          <option value="hot">Hot holding (≥ 60°C)</option>
          <option value="other">Other</option>
        </select>
      </div>
      <div>
        <label className="label">Min °C</label>
        <input name="minC" inputMode="decimal" defaultValue={unit ? (unit.minC ?? "") : "0"} className="field" placeholder="none" />
      </div>
      <div>
        <label className="label">Max °C</label>
        <input name="maxC" inputMode="decimal" defaultValue={unit ? (unit.maxC ?? "") : "4"} className="field" placeholder="none" />
      </div>
      <div>
        <label className="label">Check times (24h, comma separated)</label>
        <input name="checkTimes" required defaultValue={unit?.checkTimes.join(", ") ?? "09:00, 15:00"} className="field" />
      </div>
      <StationSelect stations={stations} value={unit?.stationId} />
      <button className="btn-primary sm:col-span-2 sm:justify-self-start">{unit ? "Save" : "Add equipment"}</button>
    </ActionForm>
  );
}

function ChecklistForm({
  locationId,
  list,
  stations,
}: {
  locationId: string;
  list?: { id: string; name: string; category: string; frequency: string; dueTime: string; dueDay: number | null; stationId: string | null };
  stations: Station[];
}) {
  return (
    <ActionForm action={A.saveChecklistAction} resetOnSuccess={!list} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="locationId" value={locationId} />
      {list && <input type="hidden" name="id" value={list.id} />}
      <div className="sm:col-span-2">
        <label className="label">Name</label>
        <input name="name" required defaultValue={list?.name} className="field" placeholder="Opening checklist" />
      </div>
      <div>
        <label className="label">Type</label>
        <select name="category" defaultValue={list?.category ?? "shift"} className="field">
          <option value="opening">Opening</option>
          <option value="closing">Closing</option>
          <option value="cleaning">Cleaning</option>
          <option value="shift">Shift</option>
          <option value="maintenance">Maintenance</option>
        </select>
      </div>
      <div>
        <label className="label">Repeats</label>
        <select name="frequency" defaultValue={list?.frequency ?? "daily"} className="field">
          <option value="daily">Every open day</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
      </div>
      <div>
        <label className="label">Due by</label>
        <input name="dueTime" type="time" required defaultValue={list?.dueTime ?? "09:00"} className="field" />
      </div>
      <div>
        <label className="label">Due day (weekly: 1=Mon…7=Sun · monthly: 1–28)</label>
        <input name="dueDay" type="number" min={1} max={28} defaultValue={list?.dueDay ?? ""} className="field" />
      </div>
      <StationSelect stations={stations} value={list?.stationId} />
      <button className="btn-primary sm:col-span-3 sm:justify-self-start">{list ? "Save" : "Add checklist"}</button>
    </ActionForm>
  );
}
