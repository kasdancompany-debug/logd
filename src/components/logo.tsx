import { BRAND } from "@/lib/brand";

/** The mark: a logbook "D" whose counter holds a checkmark — "logged, done". */
export function LogoMark({ className = "h-8 w-8", inverted = false }: { className?: string; inverted?: boolean }) {
  const bg = inverted ? "#D5E9A7" : "#142E26";
  const fg = inverted ? "#142E26" : "#D5E9A7";
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill={bg} />
      <path d="M20 14h11c10.5 0 18 7.6 18 18s-7.5 18-18 18H20z" fill="none" stroke={fg} strokeWidth="6" strokeLinejoin="round" />
      <path d="M27 32.5l4.5 4.5 8-9" fill="none" stroke={fg} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ className = "", inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark className="h-7 w-7" inverted={inverted} />
      <span className={`display text-[26px] leading-none tracking-[0.02em] ${inverted ? "text-cream" : "text-forest"}`}>
        {BRAND.name}
        <span className={inverted ? "text-lime" : "text-lime-600"}>.</span>
      </span>
    </span>
  );
}
