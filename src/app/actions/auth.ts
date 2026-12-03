"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { authenticate, signup } from "@/lib/services/accounts";
import { rateLimit } from "@/lib/services/ratelimit";
import { AppError } from "@/lib/services/core";
import { clientIp, endSession, startSession } from "@/lib/server/session";

export type FormState = { error?: string; values?: Record<string, string> } | undefined;

function str(f: FormData, k: string) {
  return String(f.get(k) ?? "");
}

export async function signupAction(_: FormState, form: FormData): Promise<FormState> {
  const values = Object.fromEntries(["businessName", "ownerName", "email", "locationName", "timezone", "templateId"].map((k) => [k, str(form, k)]));
  try {
    const d = await getDb();
    await rateLimit(d, `signup:${await clientIp()}`, 10, 3600);
    const { owner } = await signup(d, {
      businessName: values.businessName,
      ownerName: values.ownerName,
      email: values.email,
      password: str(form, "password"),
      locationName: values.locationName || values.businessName,
      timezone: values.timezone || "America/Toronto",
      templateId: values.templateId || "cafe",
    });
    await startSession(owner.id);
  } catch (e) {
    if (e instanceof AppError) return { error: e.message, values };
    console.error(e);
    return { error: "Something went wrong. Please try again.", values };
  }
  redirect("/app?welcome=1");
}

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email");
  try {
    const user = await authenticate(await getDb(), email, str(form, "password"), await clientIp());
    if (user.role === "staff") return { error: "Team members sign in with their PIN on the kitchen tablet or QR code.", values: { email } };
    await startSession(user.id);
  } catch (e) {
    if (e instanceof AppError) return { error: e.message, values: { email } };
    console.error(e);
    return { error: "Something went wrong. Please try again.", values: { email } };
  }
  redirect("/app");
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}
