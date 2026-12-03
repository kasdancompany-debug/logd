import { LegalPage } from "@/components/marketing/legal";
import { BRAND } from "@/lib/brand";

export const metadata = { title: "Privacy Policy" };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>This draft describes how {BRAND.name} handles information. It is written with Canada&apos;s PIPEDA in mind and has not yet been reviewed by counsel.</p>
      <h2>What we collect</h2>
      <p>
        Account details for owners and managers (name, email, hashed password); team member names and hashed PINs; the operational records you create
        (temperatures, checklist completions, notes, optional photos, certifications); and basic technical logs.
      </p>
      <h2>How we use it</h2>
      <p>Only to provide the service: showing your records, sending the alerts and summaries you rely on, billing, and keeping the service secure. We do not sell data or use it for advertising.</p>
      <h2>Where it lives</h2>
      <p>Data is stored with our infrastructure providers (database hosting, email delivery, payment processing). [List providers and regions before launch.]</p>
      <h2>Your rights</h2>
      <p>Owners can export all business data at any time and permanently delete their account from Settings. Contact {BRAND.supportEmail} for access or correction requests.</p>
      <h2>Retention</h2>
      <p>Records are kept while your account is active so they are available for inspections. Deleted accounts are removed from the live database immediately and from backups within [X] days.</p>
    </LegalPage>
  );
}
