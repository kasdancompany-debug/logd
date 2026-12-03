// Creates a demo café you can sign into locally: `npm run seed`
// Owner login:  owner@kasdan.test / kasdan-demo-2026
// Staff PINs:   Maria 1234 · Sam 2468
// (Stop `npm run dev` first — the embedded database allows one process at a time.)
import path from "node:path";
import { createLocalDb } from "../src/db";
import { signup } from "../src/lib/services/accounts";
import { addStaff } from "../src/lib/services/setup";
import type { Actor } from "../src/lib/services/core";

async function main() {
  const d = await createLocalDb(path.join(process.cwd(), ".data", "pglite"));
  const { business, owner } = await signup(d, {
    businessName: "Kasdan Co.",
    ownerName: "Owner",
    email: "owner@kasdan.test",
    password: "kasdan-demo-2026",
    locationName: "Main Street",
    timezone: "America/Toronto",
    templateId: "bakery",
  });
  const actor: Actor = { userId: owner.id, name: owner.name, role: "owner", businessId: business.id, email: owner.email };
  await addStaff(d, actor, { name: "Maria", pin: "1234" });
  await addStaff(d, actor, { name: "Sam", pin: "2468" });
  console.log("Seeded Kasdan Co. — sign in with owner@kasdan.test / kasdan-demo-2026");
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
