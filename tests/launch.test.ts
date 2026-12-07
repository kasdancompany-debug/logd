import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createLocalDb, schema, type DB } from "@/db";
import { actorFromSession, authenticate, changePassword, createSession, requestPasswordReset, resetPassword, signup } from "@/lib/services/accounts";
import { addCertification, addLocation, addStation, addStaff } from "@/lib/services/setup";
import { runTick } from "@/lib/services/cron";
import type { Actor } from "@/lib/services/core";
import type { Email } from "@/lib/email";

let d: DB;
let owner: Actor;
let locationId: string;

beforeAll(async () => {
  d = await createLocalDb();
  const r = await signup(d, {
    businessName: "Launch Café",
    ownerName: "Owner",
    email: "launch@example.com",
    password: "first-password",
    locationName: "Main",
    timezone: "America/Toronto",
    templateId: "cafe",
  });
  owner = { userId: r.owner.id, name: "Owner", role: "owner", businessId: r.business.id, email: "launch@example.com" };
  locationId = r.location.id;
});

const setPlan = (plan: string, status = "active") =>
  d.update(schema.businesses).set({ plan, subscriptionStatus: status }).where(eq(schema.businesses.id, owner.businessId));

describe("password reset", () => {
  it("works once, signs out other sessions, and stays silent for unknown emails", async () => {
    expect(await requestPasswordReset(d, "nobody@example.com", "1.1.1.1")).toBeNull();
    const { token: oldSession } = await createSession(d, owner.userId);
    const r = (await requestPasswordReset(d, "LAUNCH@example.com", "1.1.1.1"))!;
    await resetPassword(d, r.token, "second-password");
    expect(await actorFromSession(d, oldSession)).toBeNull();
    await expect(resetPassword(d, r.token, "third-password")).rejects.toThrow(/expired or was already used/);
    expect((await authenticate(d, "launch@example.com", "second-password", "2.2.2.2")).id).toBe(owner.userId);
  });

  it("change password requires the current one", async () => {
    await expect(changePassword(d, owner, "wrong", "whatever-123")).rejects.toThrow(/current password/);
    await changePassword(d, owner, "second-password", "third-password");
    expect((await authenticate(d, "launch@example.com", "third-password", "3.3.3.3")).id).toBe(owner.userId);
  });
});

describe("plan features", () => {
  it("trial gets everything", async () => {
    await setPlan("pro", "trialing");
    await expect(addStation(d, owner, locationId, "Walk-in")).resolves.toBeTruthy();
  });

  it("starter: no QR stations, certifications or alert emails", async () => {
    await setPlan("starter");
    await expect(addStation(d, owner, locationId, "Bar")).rejects.toThrow(/Professional plan/);
    const staff = await addStaff(d, owner, { name: "Sam", pin: "1234" });
    await expect(addCertification(d, owner, { userId: staff.id, name: "Food Handler", expiresOn: "2027-01-01" })).rejects.toThrow(/Professional plan/);
    await d.update(schema.locations).set({ createdAt: new Date("2026-11-01T12:00:00Z") });
    const sent: Email[] = [];
    await runTick(d, async (e) => void sent.push(e), new Date("2026-12-03T16:00:00Z"));
    expect(sent).toHaveLength(0);
  });

  it("multi-location is capped at 3 locations", async () => {
    await setPlan("multi");
    await addLocation(d, owner, { name: "Second", timezone: "America/Toronto" });
    await addLocation(d, owner, { name: "Third", timezone: "America/Toronto" });
    await expect(addLocation(d, owner, { name: "Fourth", timezone: "America/Toronto" })).rejects.toThrow(/up to 3/);
  });
});
