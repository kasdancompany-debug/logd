import "server-only";
import { AppError } from "@/lib/services/core";

export type Result<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

/** Turns thrown errors into a friendly result; unexpected errors are logged, never leaked. */
export async function attempt<T>(fn: () => Promise<T>, message?: string): Promise<Result<T>> {
  try {
    const data = await fn();
    return { ok: true, data, message };
  } catch (e) {
    // Let Next.js redirects/notFound propagate.
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
    if (e instanceof AppError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
