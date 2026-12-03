/** Rename the product here. Everything user-facing reads from this file. */
export const BRAND = {
  name: "LOGD",
  spoken: "logged",
  tagline: "Every shift, logged.",
  promise: "Good kitchens run on good habits.",
  description:
    "Replace your paper logs, cleaning checklists and food safety binders with one simple digital workspace.",
  supportEmail: process.env.SUPPORT_EMAIL || "hello@logd.ca",
} as const;

export const PLANS = {
  starter: { name: "Starter", monthly: 29, blurb: "One location, the essentials" },
  pro: { name: "Professional", monthly: 59, blurb: "Everything, for one location" },
  multi: { name: "Multi-location", monthly: 149, blurb: "Up to 3 locations" },
} as const;

export type PlanId = keyof typeof PLANS;

export const TRIAL_DAYS = 14;
/** After a trial or payment lapses, logging keeps working this long before pausing. Records are never locked. */
export const GRACE_DAYS = 7;
