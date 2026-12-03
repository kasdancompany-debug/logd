import { getDb } from "@/db";
import { getRecords, toCSV } from "@/lib/services/history";
import { canManage, ownedLocation } from "@/lib/services/core";
import { currentLocationId, getActor } from "@/lib/server/session";
import { addDays, localNow } from "@/lib/time";

export async function GET(req: Request) {
  const actor = await getActor();
  if (!actor || !canManage(actor)) return new Response("Unauthorized", { status: 401 });
  const url = new URL(req.url);
  try {
    const d = await getDb();
    const locationId = await currentLocationId(actor);
    const to = url.searchParams.get("to") ?? localNow((await ownedLocation(d, actor, locationId)).timezone).date;
    const from = url.searchParams.get("from") ?? addDays(to, -30);
    const { location, rows } = await getRecords(d, actor, locationId, from, to);
    const name = `${location.name.replace(/[^\w-]+/g, "-")}-records-${from}-to-${to}.csv`;
    return new Response("﻿" + toCSV(rows, location.timezone), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" },
    });
  } catch (e) {
    return new Response((e as Error).message, { status: 400 });
  }
}
