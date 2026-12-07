import { BRAND } from "./brand";

export type Email = { to: string[]; subject: string; html: string };
export type Sender = (e: Email) => Promise<void>;

/** Resend over plain fetch. Without RESEND_API_KEY, emails are printed to the server log (dev). */
export const sendEmail: Sender = async ({ to, subject, html }) => {
  if (!to.length) return;
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    const links = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    console.log(`[email:dev] to=${to.join(",")} subject="${subject}"${links.length ? ` links=${links.join(" ")}` : ""}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || `${BRAND.name} <alerts@${new URL(appUrl()).hostname}>`,
      to,
      subject,
      html,
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
};

export function appUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Minimal, client-safe email layout. */
export function emailLayout(title: string, bodyLines: string[], cta?: { label: string; href: string }) {
  return `<!doctype html><html><body style="margin:0;background:#F5F3EB;font-family:Poppins,Helvetica,Arial,sans-serif;color:#282828">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<div style="font-weight:700;font-size:20px;color:#142E26;letter-spacing:.04em">${BRAND.name}</div>
<div style="background:#fff;border-radius:16px;padding:24px;margin-top:16px">
<h1 style="font-size:18px;margin:0 0 12px;color:#142E26">${esc(title)}</h1>
${bodyLines.map((l) => `<p style="margin:0 0 8px;font-size:14px;line-height:1.5">${esc(l)}</p>`).join("")}
${cta ? `<a href="${cta.href}" style="display:inline-block;margin-top:12px;background:#142E26;color:#D5E9A7;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:600;font-size:14px">${esc(cta.label)}</a>` : ""}
</div>
<p style="font-size:12px;color:#777;margin-top:16px">${esc(BRAND.tagline)}</p>
</div></body></html>`;
}
