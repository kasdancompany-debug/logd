"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="grid min-h-dvh place-items-center px-5 text-center">
      <div>
        <h1 className="text-3xl font-semibold text-forest">Something went wrong</h1>
        <p className="mt-2 text-muted">Nothing you logged was lost. Please try again — if it keeps happening, jot it on paper and let us know.</p>
        <button onClick={reset} className="btn-primary mt-8">
          Try again
        </button>
        {error.digest && <p className="mt-6 text-xs text-muted">Reference: {error.digest}</p>}
      </div>
    </main>
  );
}
