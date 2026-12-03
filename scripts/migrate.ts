// Applies pending migrations to DATABASE_URL. Runs during deploy (`npm run vercel-build`).
import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("DATABASE_URL not set — skipping (local dev migrates itself).");
    return;
  }
  // Migrations need a session connection: use Supabase's direct/session URL here if available.
  const client = postgres(process.env.DATABASE_URL_UNPOOLED || url, { max: 1, prepare: false });
  await migrate(drizzle(client), { migrationsFolder: path.join(process.cwd(), "drizzle") });
  await client.end();
  console.log("Migrations applied.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
