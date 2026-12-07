"use client";

import { useState, useTransition } from "react";
import { createInspectorLinkAction } from "@/app/actions/manage";
import { CopyButton } from "@/components/copy-button";

/** "The inspector is here" — one tap to a read-only link of the last 90 days. */
export function InspectorShare() {
  const [days, setDays] = useState(1);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (url) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-forest">Show this on your phone, or send it to the inspector. It&apos;s read-only and turns off by itself.</p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 basis-full truncate rounded-lg bg-cream px-3 py-2 text-xs text-forest">{url}</code>
          <CopyButton text={url} label="Copy link" />
          <a href={url} target="_blank" rel="noreferrer" className="btn-outline py-2">
            Open
          </a>
          {typeof navigator !== "undefined" && "share" in navigator && (
            <button type="button" className="btn-primary py-2" onClick={() => navigator.share({ title: "Food safety records", url }).catch(() => {})}>
              Share…
            </button>
          )}
        </div>
        <button onClick={() => setUrl(null)} className="text-xs text-muted underline">
          Make another link
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div>
        <label className="label" htmlFor="ilabel">
          For <span className="font-normal text-muted">(optional)</span>
        </label>
        <input id="ilabel" value={label} onChange={(e) => setLabel(e.target.value)} className="field py-2" placeholder="e.g. Routine inspection" />
      </div>
      <div>
        <label className="label" htmlFor="idays">
          Link works for
        </label>
        <select id="idays" value={days} onChange={(e) => setDays(Number(e.target.value))} className="field py-2">
          <option value={1}>24 hours</option>
          <option value={7}>7 days</option>
          <option value={30}>30 days</option>
        </select>
      </div>
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await createInspectorLinkAction(days, label);
            if (r.ok) setUrl(r.url);
            else setError(r.error);
          })
        }
        className="btn-primary"
      >
        {pending ? "Creating…" : "Create inspector link"}
      </button>
      {error && <p className="w-full rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">{error}</p>}
    </div>
  );
}
