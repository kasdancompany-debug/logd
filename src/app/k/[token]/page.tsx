import type { Metadata } from "next";
import { KioskPage } from "@/components/kiosk/kiosk-page";

export const metadata: Metadata = { title: "Kitchen", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <KioskPage token={(await params).token} />;
}
