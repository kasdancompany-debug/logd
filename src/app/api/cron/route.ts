import { getDb } from "@/db";
import { runTick } from "@/lib/services/cron";
import { sendEmail } from "@/lib/email";
import { sendSms } from "@/lib/sms";

/**
 * Call every 15 minutes with `Authorization: Bearer $CRON_SECRET`
 * (Vercel Cron does this automatically). Idempotent: safe to call late, early or twice.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const result = await runTick(await getDb(), sendEmail, new Date(), sendSms);
  return Response.json(result, { status: result.ok ? 200 : 500 });
}
