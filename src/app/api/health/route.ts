import { sql } from "drizzle-orm";
import { getDb } from "@/db";

/** For uptime monitors (e.g. UptimeRobot, free): 200 when the app and database are reachable. */
export async function GET() {
  try {
    await (await getDb()).execute(sql`select 1`);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
