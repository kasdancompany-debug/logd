"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { closeCooling, logCooling, logDelivery, startCooling } from "@/lib/services/cooling";
import { textOutOfRange } from "@/lib/services/alerts";
import { sendSms } from "@/lib/sms";
import { getDb } from "@/db";
import { assertCanWrite } from "@/lib/services/billing";
import { AppError, type Actor } from "@/lib/services/core";
import { completeItem, correctTemp, recordTemp, undoCompletion } from "@/lib/services/records";
import { authenticatePin } from "@/lib/services/accounts";
import { attempt, type Result } from "@/lib/server/result";
import { currentLocationId, endSession, getActor, getScopedActor, resolveScope, startStaffSession, STAFF_COOKIE } from "@/lib/server/session";

/**
 * `scope` is null on the manager app, or the kiosk/station token on shared-device pages.
 * Station/kiosk actions are restricted to that page's location.
 */
async function who(scopeToken: string | null): Promise<{ actor: Actor; onlyLocationId?: string; locationId: string }> {
  if (scopeToken) {
    const scope = await resolveScope(scopeToken);
    if (!scope) throw new AppError("This link is no longer valid. Ask a manager for the new QR code.", "not_found");
    const actor = await getScopedActor(scope);
    if (!actor) throw new AppError("Your session timed out. Tap your name to sign in again.", "forbidden");
    return { actor, onlyLocationId: scope.locationId, locationId: scope.locationId };
  }
  const actor = await getActor();
  if (!actor) throw new AppError("Please sign in again.", "forbidden");
  return { actor, locationId: await currentLocationId(actor) };
}

function refresh(scopeToken: string | null) {
  revalidatePath("/app", "layout");
  if (scopeToken) {
    revalidatePath(`/k/${scopeToken}`);
    revalidatePath(`/s/${scopeToken}`);
  }
}

export async function tickItem(scopeToken: string | null, itemId: string, photoDataUrl?: string, note?: string): Promise<Result<{ alreadyDoneBy?: string }>> {
  return attempt(async () => {
    const { actor, onlyLocationId } = await who(scopeToken);
    const d = await getDb();
    await assertCanWrite(d, actor.businessId);
    const r = await completeItem(d, actor, { itemId, photoDataUrl, note, onlyLocationId });
    refresh(scopeToken);
    return r.alreadyDone ? { alreadyDoneBy: r.completion.completedByName } : {};
  });
}

export async function untickItem(scopeToken: string | null, completionId: string): Promise<Result> {
  return attempt(async () => {
    const { actor } = await who(scopeToken);
    await undoCompletion(await getDb(), actor, completionId, "Unchecked");
    refresh(scopeToken);
    return undefined;
  });
}

export async function logTemp(scopeToken: string | null, unitId: string, valueC: number, correctiveAction?: string): Promise<Result> {
  return attempt(async () => {
    const { actor, onlyLocationId } = await who(scopeToken);
    const d = await getDb();
    await assertCanWrite(d, actor.businessId);
    const reading = await recordTemp(d, actor, { unitId, valueC, correctiveAction, onlyLocationId });
    // Out of range? Text the owner right away (after the response, so staff aren't kept waiting).
    if (!reading.inRange) after(() => textOutOfRange(d, sendSms, reading.id).catch((e) => console.error("SMS failed", e)));
    refresh(scopeToken);
    return undefined;
  });
}

export async function fixTemp(scopeToken: string | null, readingId: string, valueC: number, reason: string, correctiveAction?: string): Promise<Result> {
  return attempt(async () => {
    const { actor } = await who(scopeToken);
    await correctTemp(await getDb(), actor, { readingId, valueC, reason, correctiveAction });
    refresh(scopeToken);
    return undefined;
  });
}

export async function pinSignIn(scopeToken: string, userId: string, pin: string): Promise<Result> {
  return attempt(async () => {
    const scope = await resolveScope(scopeToken);
    if (!scope) throw new AppError("This link is no longer valid.", "not_found");
    const user = await authenticatePin(await getDb(), scope.businessId, userId, pin, scopeToken);
    await startStaffSession(user.id, scopeToken);
    refresh(scopeToken);
    return undefined;
  });
}

export async function pinSignOut(scopeToken: string): Promise<Result> {
  return attempt(async () => {
    await endSession(STAFF_COOKIE);
    refresh(scopeToken);
    return undefined;
  });
}

// --- Cooling ------------------------------------------------------------------

export async function startCoolingAction(scopeToken: string | null, food: string, startTempC: number): Promise<Result> {
  return attempt(async () => {
    const { actor, locationId } = await who(scopeToken);
    const d = await getDb();
    await assertCanWrite(d, actor.businessId);
    await startCooling(d, actor, { locationId, food, startTempC });
    refresh(scopeToken);
    return undefined;
  });
}

export async function logCoolingAction(scopeToken: string | null, batchId: string, valueC: number): Promise<Result<{ status: string }>> {
  return attempt(async () => {
    const { actor, onlyLocationId } = await who(scopeToken);
    const d = await getDb();
    await assertCanWrite(d, actor.businessId);
    const state = await logCooling(d, actor, { batchId, valueC, onlyLocationId });
    refresh(scopeToken);
    return { status: state.status };
  });
}

export async function discardCoolingAction(scopeToken: string | null, batchId: string, note: string): Promise<Result> {
  return attempt(async () => {
    const { actor, onlyLocationId } = await who(scopeToken);
    await closeCooling(await getDb(), actor, { batchId, outcome: "discarded", note, onlyLocationId });
    refresh(scopeToken);
    return undefined;
  });
}

// --- Deliveries ---------------------------------------------------------------

export async function logDeliveryAction(
  scopeToken: string | null,
  input: { supplier: string; category: string; valueC: number | null; accepted: boolean; note?: string; photoDataUrl?: string },
): Promise<Result> {
  return attempt(async () => {
    const { actor, locationId } = await who(scopeToken);
    const d = await getDb();
    await assertCanWrite(d, actor.businessId);
    await logDelivery(d, actor, { ...input, locationId });
    refresh(scopeToken);
    return undefined;
  });
}
