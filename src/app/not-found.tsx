import Link from "next/link";
import { Wordmark } from "@/components/logo";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-5 text-center">
      <div>
        <Wordmark className="justify-center" />
        <h1 className="mt-8 text-3xl font-semibold text-forest">We couldn&apos;t find that page</h1>
        <p className="mt-2 text-muted">If you scanned a QR code, it may have been replaced. Ask a manager for the new one.</p>
        <Link href="/" className="btn-primary mt-8">
          Go home
        </Link>
      </div>
    </main>
  );
}
