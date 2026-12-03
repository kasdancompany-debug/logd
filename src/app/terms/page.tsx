import { LegalPage } from "@/components/marketing/legal";
import { BRAND } from "@/lib/brand";

export const metadata = { title: "Terms of Service" };

export default function Terms() {
  return (
    <LegalPage title="Terms of Service">
      <p>These draft terms govern use of {BRAND.name}. They have not yet been reviewed by counsel.</p>
      <h2>The service</h2>
      <p>
        {BRAND.name} is a record-keeping tool for food businesses. Templates, default temperature ranges and reminders are provided for convenience and are not
        legal or regulatory advice. You are responsible for confirming the requirements that apply to your business and for the accuracy of the records your team
        enters.
      </p>
      <h2>Subscriptions</h2>
      <p>Plans are billed monthly or yearly per the pricing page, in CAD, plus applicable taxes. You can cancel any time; access continues to the end of the paid period. Your records remain exportable after cancellation.</p>
      <h2>Your data</h2>
      <p>You own your data. You can export it or delete your account at any time.</p>
      <h2>Availability</h2>
      <p>We work hard to keep {BRAND.name} available but do not guarantee uninterrupted service. Keep a paper fallback for outages.</p>
      <h2>Limitation of liability</h2>
      <p>[To be drafted by counsel.]</p>
    </LegalPage>
  );
}
