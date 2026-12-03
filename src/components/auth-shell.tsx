import Link from "next/link";
import { Wordmark } from "@/components/logo";
import { BRAND } from "@/lib/brand";

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-5 py-8 sm:px-10">
        <Link href="/" className="self-start">
          <Wordmark />
        </Link>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <h1 className="text-3xl font-semibold tracking-tight text-forest">{title}</h1>
          {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-6 text-sm text-muted">{footer}</div>}
        </div>
      </div>
      <aside className="relative hidden overflow-hidden bg-forest p-12 text-cream lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-end">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-lime/10" />
        <div className="absolute -right-10 top-40 h-56 w-56 rounded-full bg-lime/10" />
        <p className="text-4xl font-semibold leading-tight">{BRAND.promise}</p>
        <p className="mt-4 max-w-md text-cream/70">{BRAND.description}</p>
        <p className="mt-10 text-sm font-semibold tracking-[0.2em] text-lime">{BRAND.tagline.toUpperCase()}</p>
      </aside>
    </main>
  );
}
