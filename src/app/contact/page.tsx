import { SiteFooter, SiteHeader } from "@/components/marketing/chrome";
import { BRAND } from "@/lib/brand";

export const metadata = { title: "Contact" };

export default function Contact() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-5 py-20 text-center">
        <p className="eyebrow">Contact</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-forest">Talk to a real person</h1>
        <p className="mt-4 text-lg text-muted">
          {BRAND.name} is run by people who run a café. Questions, a demo, or help setting up your kitchen: email us and we&apos;ll reply within one business day.
        </p>
        <a href={`mailto:${BRAND.supportEmail}`} className="btn-primary mt-8 px-8 py-4 text-base">
          {BRAND.supportEmail}
        </a>
      </main>
      <SiteFooter />
    </>
  );
}
