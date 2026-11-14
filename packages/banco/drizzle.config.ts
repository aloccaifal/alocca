import { fileURLToPath } from "node:url"

import { config } from "dotenv"
import { defineConfig } from "drizzle-kit"

// O .env fica na raiz do repositório (ver .env.example).
config({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true })

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://aloca:aloca@localhost:5432/aloca",
  },
})
