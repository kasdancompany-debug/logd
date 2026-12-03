import { getDb } from "@/db";
import { exportBusiness } from "@/lib/services/history";
import { canManage } from "@/lib/services/core";
import { getActor } from "@/lib/server/session";

export async function GET() {
  const actor = await getActor();
  if (!actor || !canManage(actor)) return new Response("Unauthorized", { status: 401 });
  const data = await exportBusiness(await getDb(), actor);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="logd-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
