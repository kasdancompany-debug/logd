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
          <h1 className="display text-5xl text-forest">{title}</h1>
          {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-6 text-sm text-muted">{footer}</div>}
        </div>
      </div>
      <aside className="relative hidden overflow-hidden bg-forest p-12 text-cream lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-end">
        <p className="display text-7xl">{BRAND.promise}</p>
        <p className="mt-4 max-w-md text-cream/70">{BRAND.description}</p>
        <p className="num mt-10 text-sm uppercase tracking-[0.12em] text-lime">{BRAND.tagline}</p>
      </aside>
    </main>
  );
}
