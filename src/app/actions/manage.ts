"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { AppError, type Actor } from "@/lib/services/core";
import * as setup from "@/lib/services/setup";
import { deleteBusiness, getBusiness } from "@/lib/services/billing";
import { currentLocationId, endSession, requireManagerActor, setCurrentLocation } from "@/lib/server/session";
import type { Role } from "@/lib/services/core";

export type ActionState = { ok?: boolean; error?: string; message?: string; at?: number } | undefined;

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Wraps a form action: auth, friendly errors, revalidation. */
async function run(fn: (actor: Actor, d: Awaited<ReturnType<typeof getDb>>) => Promise<string | void>): Promise<ActionState> {
  const actor = await requireManagerActor();
  try {
    const message = await fn(actor, await getDb());
    revalidatePath("/app", "layout");
    return { ok: true, message: message || "Saved", at: Date.now() };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message, at: Date.now() };
    console.error(e);
    return { ok: false, error: "Something went wrong. Please try again.", at: Date.now() };
  }
}

export async function switchLocation(id: string) {
  const actor = await requireManagerActor();
  const locs = await setup.listLocations(await getDb(), actor);
  if (locs.some((l) => l.id === id)) await setCurrentLocation(id);
  revalidatePath("/app", "layout");
}

// --- Team -------------------------------------------------------------------

export async function addStaffAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.addStaff(d, a, { name: s(f, "name"), pin: s(f, "pin") });
    return `${s(f, "name")} added. They can sign in with their PIN now.`;
  });
}

export async function addManagerAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.addManager(d, a, { name: s(f, "name"), email: s(f, "email"), password: String(f.get("password") ?? ""), pin: s(f, "pin") || undefined });
    return `${s(f, "name")} can now sign in as a manager.`;
  });
}

export async function setPinAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.setPin(d, a, s(f, "userId"), s(f, "pin"));
    return "PIN updated";
  });
}

export async function setActiveAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.setActive(d, a, s(f, "userId"), s(f, "active") === "1");
  });
}

export async function setRoleAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.setRole(d, a, s(f, "userId"), s(f, "role") as Role);
  });
}

export async function addCertAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.addCertification(d, a, { userId: s(f, "userId"), name: s(f, "name"), expiresOn: s(f, "expiresOn") || null });
    return "Certificate added. We'll remind managers before it expires.";
  });
}

export async function removeCertAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.removeCertification(d, a, s(f, "id"));
    return "Removed";
  });
}

// --- Locations & stations ----------------------------------------------------

export async function updateLocationAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.updateLocation(d, a, s(f, "id"), { name: s(f, "name"), timezone: s(f, "timezone"), openDays: f.getAll("openDays").join("") });
  });
}

export async function addLocationAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    const loc = await setup.addLocation(d, a, { name: s(f, "name"), timezone: s(f, "timezone") || "America/Toronto" });
    if (s(f, "templateId")) {
      const { applyTemplate } = await import("@/lib/services/accounts");
      const { getTemplate } = await import("@/lib/templates");
      await applyTemplate(d, a, loc.id, getTemplate(s(f, "templateId")));
    }
    await setCurrentLocation(loc.id);
    const { syncLocationQuantity } = await import("@/lib/server/stripe");
    await syncLocationQuantity(await getBusiness(d, a.businessId), (await setup.listLocations(d, a)).length).catch((e) =>
      console.error("Stripe quantity sync failed", e),
    );
    return `${loc.name} added`;
  });
}

export async function rotateKioskAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.rotateKioskToken(d, a, s(f, "id"));
    return "New kitchen link created. The old one no longer works.";
  });
}

export async function addStationAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.addStation(d, a, s(f, "locationId"), s(f, "name"));
  });
}

export async function removeStationAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.removeStation(d, a, s(f, "id"));
    return "Station removed. Its QR code no longer works.";
  });
}

// --- Equipment -----------------------------------------------------------------

function unitInput(f: FormData): setup.UnitInput {
  return {
    name: s(f, "name"),
    kind: s(f, "kind"),
    minC: s(f, "minC"),
    maxC: s(f, "maxC"),
    checkTimes: s(f, "checkTimes").split(/[,\s]+/),
    stationId: s(f, "stationId") || null,
  };
}

export async function saveUnitAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    if (s(f, "id")) await setup.updateUnit(d, a, s(f, "id"), unitInput(f));
    else await setup.addUnit(d, a, s(f, "locationId"), unitInput(f));
  });
}

export async function archiveUnitAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.archiveUnit(d, a, s(f, "id"));
    return "Removed. Past readings are kept.";
  });
}

// --- Checklists ----------------------------------------------------------------

function listInput(f: FormData): setup.ChecklistInput {
  return {
    name: s(f, "name"),
    category: s(f, "category"),
    frequency: s(f, "frequency"),
    dueTime: s(f, "dueTime") || "23:59",
    dueDay: s(f, "dueDay") ? Number(s(f, "dueDay")) : null,
    stationId: s(f, "stationId") || null,
  };
}

export async function saveChecklistAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    if (s(f, "id")) await setup.updateChecklist(d, a, s(f, "id"), listInput(f));
    else await setup.addChecklist(d, a, s(f, "locationId"), listInput(f));
  });
}

export async function archiveChecklistAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.archiveChecklist(d, a, s(f, "id"));
    return "Checklist removed. Past records are kept.";
  });
}

export async function addItemAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.addItem(d, a, s(f, "checklistId"), s(f, "label"), f.get("requiresPhoto") === "on");
  });
}

export async function updateItemAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.updateItem(d, a, s(f, "id"), s(f, "label"), f.get("requiresPhoto") === "on");
  });
}

export async function archiveItemAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.archiveItem(d, a, s(f, "id"));
    return "Task removed";
  });
}

export async function moveItemAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    await setup.moveItem(d, a, s(f, "id"), s(f, "dir") === "up" ? -1 : 1);
    return "Moved";
  });
}

// --- Account -------------------------------------------------------------------

export async function deleteBusinessAction(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerActor();
  try {
    const d = await getDb();
    const b = await deleteBusiness(d, actor, s(f, "confirm"));
    if (b.stripeSubscriptionId && process.env.STRIPE_SECRET_KEY) {
      const { stripe } = await import("@/lib/server/stripe");
      await stripe().subscriptions.cancel(b.stripeSubscriptionId).catch((e) => console.error("Stripe cancel failed", e));
    }
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message, at: Date.now() };
    console.error(e);
    return { ok: false, error: "Something went wrong.", at: Date.now() };
  }
  await endSession();
  redirect("/?deleted=1");
}

// --- Inspector links & text alerts --------------------------------------------

export async function createInspectorLinkAction(days: number, label: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const actor = await requireManagerActor();
  try {
    const d = await getDb();
    const { createInspectorLink } = await import("@/lib/services/inspector");
    const { appUrl } = await import("@/lib/email");
    const token = await createInspectorLink(d, actor, { locationId: await currentLocationId(actor), days, label });
    revalidatePath("/app/history");
    return { ok: true, url: `${appUrl()}/i/${token}` };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function revokeInspectorLinkAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    const { revokeInspectorLink } = await import("@/lib/services/inspector");
    await revokeInspectorLink(d, a, s(f, "id"));
    return "Link turned off";
  });
}

export async function setSmsAction(_: ActionState, f: FormData) {
  return run(async (a, d) => {
    const { setSmsPrefs } = await import("@/lib/services/alerts");
    await setSmsPrefs(d, a, { phone: s(f, "phone"), enabled: f.get("enabled") === "on" });
    return f.get("enabled") === "on" ? "Text alerts on" : "Text alerts off";
  });
}

export async function testSmsAction(_: ActionState, f: FormData) {
  void f;
  return run(async (a, d) => {
    const { schema } = await import("@/db");
    const { eq } = await import("drizzle-orm");
    const { sendSms } = await import("@/lib/sms");
    const [u] = await d.select().from(schema.users).where(eq(schema.users.id, a.userId));
    if (!u.phone || !u.smsAlerts) throw new AppError("Turn on text alerts and save your number first.");
    await sendSms({ to: [u.phone], body: "LOGD: test alert — you're all set. We'll text you when a fridge is out of range or a check is missed." });
    return "Test text sent";
  });
}
