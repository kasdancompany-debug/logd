import { SiteFooter, SiteHeader } from "./chrome";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-5 py-16">
        <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm font-medium text-warn">Placeholder: this document must be reviewed by a lawyer before launch.</p>
        <h1 className="mt-8 display text-5xl text-forest sm:text-6xl">{title}</h1>
        <div className="mt-8 space-y-4 text-charcoal/90 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-forest">{children}</div>
      </main>
      <SiteFooter />
    </>
  );
}
