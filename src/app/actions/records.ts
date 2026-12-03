"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { assertCanWrite } from "@/lib/services/billing";
import { AppError, type Actor } from "@/lib/services/core";
import { completeItem, correctTemp, recordTemp, undoCompletion } from "@/lib/services/records";
import { authenticatePin } from "@/lib/services/accounts";
import { attempt, type Result } from "@/lib/server/result";
import { endSession, getActor, getScopedActor, resolveScope, startStaffSession, STAFF_COOKIE } from "@/lib/server/session";

/**
 * `scope` is null on the manager app, or the kiosk/station token on shared-device pages.
 * Station/kiosk actions are restricted to that page's location.
 */
async function who(scopeToken: string | null): Promise<{ actor: Actor; onlyLocationId?: string }> {
  if (scopeToken) {
    const scope = await resolveScope(scopeToken);
    if (!scope) throw new AppError("This link is no longer valid. Ask a manager for the new QR code.", "not_found");
    const actor = await getScopedActor(scope);
    if (!actor) throw new AppError("Your session timed out. Tap your name to sign in again.", "forbidden");
    return { actor, onlyLocationId: scope.locationId };
  }
  const actor = await getActor();
  if (!actor) throw new AppError("Please sign in again.", "forbidden");
  return { actor };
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
    await recordTemp(d, actor, { unitId, valueC, correctiveAction, onlyLocationId });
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
