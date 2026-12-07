import Link from "next/link";

export function Upsell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 bg-lime-300/60 p-4 text-sm text-forest">
      <span className="flex-1">{children}</span>
      <Link href="/app/billing" className="font-semibold underline underline-offset-4">
        See plans
      </Link>
    </div>
  );
}
