"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { pinSignOut } from "@/app/actions/records";

/** Keeps a wall-mounted tablet fresh: refresh every minute and whenever it wakes up. */
export function AutoRefresh({ seconds = 60 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), seconds * 1000);
    const onVisible = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router, seconds]);
  return null;
}

export function SignOutButton({ token, name }: { token: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <button onClick={() => start(async () => void (await pinSignOut(token)))} disabled={pending} className="btn-lime py-2">
      {pending ? "…" : `Done, ${name.split(" ")[0]}`}
    </button>
  );
}
