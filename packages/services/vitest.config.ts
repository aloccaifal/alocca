import { fileURLToPath } from "node:url"

import { defineConfig } from "vitest/config"

// Os serviços rodam no Node, contra o PGlite com a semente de demonstração.
export default defineConfig({
  resolve: {
    // O `server-only` do npm lança erro fora do Next; nos testes, ele não faz nada.
    alias: { "server-only": fileURLToPath(new URL("./test/stubs/server-only.ts", import.meta.url)) },
  },
  test: {
    name: "servicos",
    environment: "node",
    include: ["test/**/*.test.ts"],
    // As disputas no PostgreSQL do Docker rodam à parte (vitest.postgres.config.ts),
    // e o PDF de verdade, com o Gotenberg (vitest.gotenberg.config.ts).
    exclude: ["test/postgres/**", "test/gotenberg/**"],
    // Cada arquivo cria o próprio PGlite e grava a semente: leva alguns segundos.
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
})
