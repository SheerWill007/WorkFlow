import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// With a config file, Prisma no longer reads .env by itself. On Vercel and in CI the
// variables are already in the environment, so this only matters locally.
config({ quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    seed: "node prisma/seed.mjs",
  },
});
