import Link from "next/link";
import { Wordmark } from "@/components/logo";
import { BRAND } from "@/lib/brand";
import { TEMPLATES } from "@/lib/templates";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-cream-200/70 bg-cream/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-5 py-3.5">
        <Link href="/" aria-label={`${BRAND.name} home`}>
          <Wordmark />
        </Link>
        <nav className="hidden gap-6 text-sm font-medium text-forest md:flex">
          <Link href="/#features">Features</Link>
          <Link href="/#pricing">Pricing</Link>
          <Link href="/#faq">FAQ</Link>
          <Link href="/contact">Contact</Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/login" className="btn-ghost hidden sm:inline-flex">
            Sign in
          </Link>
          <Link href="/signup" className="btn-primary">
            Start free
          </Link>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-forest text-cream">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-4">
        <div className="md:col-span-2">
          <Wordmark inverted />
          <p className="mt-4 max-w-sm text-sm text-cream/70">{BRAND.description}</p>
          <p className="mt-6 text-xs font-semibold tracking-[0.2em] text-lime">{BRAND.tagline.toUpperCase()}</p>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold text-lime">Made for</p>
          <ul className="space-y-2 text-sm text-cream/80">
            {TEMPLATES.map((t) => (
              <li key={t.id}>
                <Link href={`/for/${t.id}`} className="hover:text-lime">
                  {t.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold text-lime">Company</p>
          <ul className="space-y-2 text-sm text-cream/80">
            <li>
              <Link href="/contact" className="hover:text-lime">
                Contact
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:text-lime">
                Privacy
              </Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-lime">
                Terms
              </Link>
            </li>
            <li>
              <Link href="/login" className="hover:text-lime">
                Sign in
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-5 py-5 text-xs text-cream/50">
          © {new Date().getFullYear()} {BRAND.name}. {BRAND.name} helps you keep good records. It does not by itself guarantee compliance with any regulation —
          confirm requirements with your local public health unit.
        </p>
      </div>
    </footer>
  );
}
