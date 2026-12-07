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
  starter: { name: "Starter", monthly: 29, blurb: "The digital binder, per location" },
  pro: { name: "Professional", monthly: 49, blurb: "Everything, per location" },
  multi: { name: "Multi-location", monthly: 129, blurb: "Professional for up to 3 locations" },
} as const;

export type PlanId = keyof typeof PLANS;

export const TRIAL_DAYS = 14;
/** After a trial or payment lapses, logging keeps working this long before pausing. Records are never locked. */
export const GRACE_DAYS = 7;
