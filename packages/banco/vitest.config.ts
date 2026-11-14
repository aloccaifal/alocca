import { defineConfig } from "vitest/config"

// O banco roda no Node (PGlite e node-postgres), não no jsdom das telas.
export default defineConfig({
  test: {
    name: "banco",
    environment: "node",
    include: ["test/**/*.test.ts"],
    // Cada arquivo cria o próprio PGlite; subir o PostgreSQL embutido leva alguns segundos.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
})
