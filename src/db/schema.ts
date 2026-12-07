import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const businessId = () =>
  uuid("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" });

// ---------------------------------------------------------------------------
// Tenancy
// ---------------------------------------------------------------------------

export const businesses = pgTable("businesses", {
  id: id(),
  name: text("name").notNull(),
  plan: text("plan").notNull().default("pro"), // starter | pro | multi
  subscriptionStatus: text("subscription_status").notNull().default("trialing"), // trialing | active | past_due | canceled
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }).notNull(),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  createdAt: createdAt(),
});

export const locations = pgTable("locations", {
  id: id(),
  businessId: businessId(),
  name: text("name").notNull(),
  timezone: text("timezone").notNull().default("America/Toronto"),
  /** ISO weekdays the location is open, e.g. "1234567" (1 = Monday). Daily tasks only appear on open days. */
  openDays: text("open_days").notNull().default("1234567"),
  /** Secret token for the shared kitchen-tablet URL. */
  kioskToken: text("kiosk_token").notNull().unique(),
  createdAt: createdAt(),
});

export const users = pgTable(
  "users",
  {
    id: id(),
    businessId: businessId(),
    name: text("name").notNull(),
    /** Owners and managers sign in with email + password. Staff usually only have a PIN. */
    email: text("email"),
    passwordHash: text("password_hash"),
    pinHash: text("pin_hash"),
    role: text("role").notNull(), // owner | manager | staff
    active: boolean("active").notNull().default(true),
    /** E.164 mobile number for text alerts (owners/managers opt in themselves). */
    phone: text("phone"),
    smsAlerts: boolean("sms_alerts").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_email_uq").on(sql`lower(${t.email})`)],
);

export const sessions = pgTable("sessions", {
  /** sha256 of the cookie token — the raw token is never stored. */
  id: text("id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  /** When set, the session only works on that kiosk/station page (staff PIN sign-in). */
  scopeToken: text("scope_token"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

/** One-time password reset links. Only the SHA-256 of the token is stored. */
export const passwordResets = pgTable("password_resets", {
  id: text("id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------------------
// Configuration: stations, equipment, checklists
// ---------------------------------------------------------------------------

export const stations = pgTable("stations", {
  id: id(),
  businessId: businessId(),
  locationId: uuid("location_id")
    .notNull()
    .references(() => locations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  token: text("token").notNull().unique(),
  createdAt: createdAt(),
});

/** Anything with a temperature: fridges, freezers, hot-holding units. */
export const units = pgTable("units", {
  id: id(),
  businessId: businessId(),
  locationId: uuid("location_id")
    .notNull()
    .references(() => locations.id, { onDelete: "cascade" }),
  stationId: uuid("station_id").references(() => stations.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  kind: text("kind").notNull(), // fridge | freezer | hot | other
  minC: real("min_c"),
  maxC: real("max_c"),
  /** Local times a reading is expected each open day, e.g. ["09:00","15:00"]. */
  checkTimes: jsonb("check_times").$type<string[]>().notNull().default(["09:00"]),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const checklists = pgTable("checklists", {
  id: id(),
  businessId: businessId(),
  locationId: uuid("location_id")
    .notNull()
    .references(() => locations.id, { onDelete: "cascade" }),
  stationId: uuid("station_id").references(() => stations.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  category: text("category").notNull(), // opening | closing | cleaning | shift | maintenance
  frequency: text("frequency").notNull(), // daily | weekly | monthly
  /** Local "HH:MM" the list is due by. */
  dueTime: text("due_time").notNull().default("23:59"),
  /** weekly: ISO weekday it's due (1-7). monthly: day of month (1-28). */
  dueDay: integer("due_day"),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const checklistItems = pgTable("checklist_items", {
  id: id(),
  businessId: businessId(),
  checklistId: uuid("checklist_id")
    .notNull()
    .references(() => checklists.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  requiresPhoto: boolean("requires_photo").notNull().default(false),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------------------
// Records (append-only; corrections never overwrite)
// ---------------------------------------------------------------------------

/**
 * A completion of one checklist item for one period ("D2026-12-03", "W2026-11-30", "M2026-12").
 * There is no task-generation job: the period key *is* the task instance, and the partial
 * unique index makes duplicate completions impossible.
 */
export const completions = pgTable(
  "completions",
  {
    id: id(),
    businessId: businessId(),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "cascade" }),
    checklistId: uuid("checklist_id")
      .notNull()
      .references(() => checklists.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => checklistItems.id, { onDelete: "cascade" }),
    periodKey: text("period_key").notNull(),
    completedBy: uuid("completed_by").references(() => users.id, { onDelete: "set null" }),
    completedByName: text("completed_by_name").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
    note: text("note"),
    photoId: uuid("photo_id"),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedByName: text("voided_by_name"),
    voidReason: text("void_reason"),
  },
  (t) => [
    uniqueIndex("completions_live_uq").on(t.itemId, t.periodKey).where(sql`${t.voidedAt} is null`),
    index("completions_loc_period_idx").on(t.locationId, t.periodKey),
  ],
);

export const tempReadings = pgTable(
  "temp_readings",
  {
    id: id(),
    businessId: businessId(),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "cascade" }),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "cascade" }),
    /** Local calendar date at the location. */
    day: date("day", { mode: "string" }).notNull(),
    /** Index into unit.checkTimes, or null for an extra/unscheduled reading. */
    slot: integer("slot"),
    valueC: real("value_c").notNull(),
    /** Snapshot of the range in force when the reading was taken. */
    minC: real("min_c"),
    maxC: real("max_c"),
    inRange: boolean("in_range").notNull(),
    correctiveAction: text("corrective_action"),
    recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }),
    recordedByName: text("recorded_by_name").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    /** Set when a later reading corrects this one. The original stays on file. */
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    correctsId: uuid("corrects_id"),
    correctionReason: text("correction_reason"),
  },
  (t) => [
    uniqueIndex("temp_live_slot_uq")
      .on(t.unitId, t.day, t.slot)
      .where(sql`${t.supersededAt} is null and ${t.slot} is not null`),
    index("temp_loc_day_idx").on(t.locationId, t.day),
  ],
);

/** Optional photo evidence. Stored in Postgres (resized client-side to ~100 KB) — no extra storage service to break. */
export const photos = pgTable("photos", {
  id: id(),
  businessId: businessId(),
  mime: text("mime").notNull(),
  dataBase64: text("data_base64").notNull(),
  createdAt: createdAt(),
});

export const certifications = pgTable("certifications", {
  id: id(),
  businessId: businessId(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  expiresOn: date("expires_on", { mode: "string" }),
  createdAt: createdAt(),
});

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    businessId: businessId(),
    actorId: uuid("actor_id"),
    actorName: text("actor_name").notNull(),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    data: jsonb("data"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_business_at_idx").on(t.businessId, t.at)],
);

// ---------------------------------------------------------------------------
// Platform plumbing
// ---------------------------------------------------------------------------

/** Idempotency ledger: a notification is sent at most once per key. */
export const notifications = pgTable("notifications", {
  key: text("key").primaryKey(),
  businessId: uuid("business_id").references(() => businesses.id, { onDelete: "cascade" }),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
});

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
});

export const jobRuns = pgTable("job_runs", {
  id: id(),
  job: text("job").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  ok: boolean("ok"),
  summary: jsonb("summary"),
});

export const stripeEvents = pgTable("stripe_events", {
  id: text("id").primaryKey(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Cooling logs, deliveries, inspector links
// ---------------------------------------------------------------------------

/** A batch of cooked food being cooled. Two-stage rule targets are snapshotted at start. */
export const coolingBatches = pgTable(
  "cooling_batches",
  {
    id: id(),
    businessId: businessId(),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "cascade" }),
    food: text("food").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    startTempC: real("start_temp_c").notNull(),
    stage1TargetC: real("stage1_target_c").notNull(),
    stage1Minutes: integer("stage1_minutes").notNull(),
    stage2TargetC: real("stage2_target_c").notNull(),
    stage2Minutes: integer("stage2_minutes").notNull(),
    startedBy: uuid("started_by").references(() => users.id, { onDelete: "set null" }),
    startedByName: text("started_by_name").notNull(),
    /** active | passed | failed | discarded */
    status: text("status").notNull().default("active"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closedByName: text("closed_by_name"),
    note: text("note"),
  },
  (t) => [index("cooling_loc_status_idx").on(t.locationId, t.status)],
);

export const coolingChecks = pgTable("cooling_checks", {
  id: id(),
  businessId: businessId(),
  batchId: uuid("batch_id")
    .notNull()
    .references(() => coolingBatches.id, { onDelete: "cascade" }),
  valueC: real("value_c").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull(),
  byId: uuid("by_id").references(() => users.id, { onDelete: "set null" }),
  byName: text("by_name").notNull(),
});

export const deliveries = pgTable(
  "deliveries",
  {
    id: id(),
    businessId: businessId(),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "cascade" }),
    supplier: text("supplier").notNull(),
    /** chilled | frozen | hot | dry */
    category: text("category").notNull(),
    valueC: real("value_c"),
    inRange: boolean("in_range").notNull(),
    accepted: boolean("accepted").notNull(),
    note: text("note"),
    photoId: uuid("photo_id"),
    at: timestamp("at", { withTimezone: true }).notNull(),
    byId: uuid("by_id").references(() => users.id, { onDelete: "set null" }),
    byName: text("by_name").notNull(),
  },
  (t) => [index("deliveries_loc_at_idx").on(t.locationId, t.at)],
);

/** Read-only, expiring links for a health inspector. Only the token hash is stored. */
export const inspectorLinks = pgTable("inspector_links", {
  id: text("id").primaryKey(),
  businessId: businessId(),
  locationId: uuid("location_id")
    .notNull()
    .references(() => locations.id, { onDelete: "cascade" }),
  label: text("label"),
  createdByName: text("created_by_name").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: createdAt(),
});
