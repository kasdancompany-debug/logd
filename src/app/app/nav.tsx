"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { switchLocation } from "@/app/actions/manage";

const LINKS = [
  { href: "/app", label: "Today", icon: "M4 12l8-8 8 8M6 10v10h12V10" },
  { href: "/app/history", label: "Records", icon: "M5 4h14v16H5zM9 8h6M9 12h6M9 16h4" },
  { href: "/app/setup", label: "Setup", icon: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" },
  { href: "/app/team", label: "Team", icon: "M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM21 19v-1a4 4 0 00-3-3.9M15.5 3.1a3.5 3.5 0 010 6.8" },
];

export function NavLinks({ variant }: { variant: "top" | "bottom" }) {
  const path = usePathname();
  const active = (href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));
  if (variant === "top") {
    return (
      <ul className="flex gap-1">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className={`rounded-full px-4 py-2 text-sm font-medium transition ${active(l.href) ? "bg-forest text-lime" : "text-forest hover:bg-cream-200"}`}>
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="grid grid-cols-4">
      {LINKS.map((l) => (
        <li key={l.href}>
          <Link href={l.href} className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${active(l.href) ? "text-forest" : "text-muted"}`}>
            <span className={`grid h-8 w-14 place-items-center rounded-full transition ${active(l.href) ? "bg-lime" : ""}`}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={l.icon} />
              </svg>
            </span>
            {l.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function LocationSwitcher({ locations, current }: { locations: { id: string; name: string }[]; current: string }) {
  return (
    <select
      defaultValue={current}
      onChange={(e) => switchLocation(e.target.value)}
      className="max-w-40 rounded-full border border-cream-300 bg-white px-3 py-2 text-sm font-medium text-forest"
      aria-label="Location"
    >
      {locations.map((l) => (
        <option key={l.id} value={l.id}>
          {l.name}
        </option>
      ))}
    </select>
  );
}
