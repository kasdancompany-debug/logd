export type Sms = { to: string[]; body: string };
export type SmsSender = (m: Sms) => Promise<void>;

/**
 * Twilio over plain fetch. Without TWILIO_* env vars, texts are printed to the server log (dev).
 * Recipients are owners/managers who entered their own number and opted in (Settings).
 */
export const sendSms: SmsSender = async ({ to, body }) => {
  if (!to.length) return;
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM;
  if (!sid || !token || !from) {
    console.log(`[sms:dev] to=${to.join(",")} body="${body}"`);
    return;
  }
  const failures: string[] = [];
  for (const number of to) {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: number, From: from, Body: body.slice(0, 600) }),
    });
    if (!res.ok) failures.push(`${number}: ${res.status} ${await res.text()}`);
  }
  if (failures.length) throw new Error(`Twilio: ${failures.join("; ")}`);
};

/** Normalise a North American or international number to E.164, or throw. */
export function normalisePhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(digits)) return digits;
  const only = digits.replace(/\D/g, "");
  if (only.length === 10) return `+1${only}`;
  if (only.length === 11 && only.startsWith("1")) return `+${only}`;
  throw new Error("Enter a mobile number like 416-555-0123.");
}
