import { fileURLToPath } from "node:url"

import { defineConfig } from "vitest/config"

/** Peças comuns aos dois arquivos de configuração do Vitest do pacote. */
export const comum = {
  resolve: {
    // O `server-only` do npm lança erro fora do Next; nos testes, ele não faz nada.
    alias: { "server-only": fileURLToPath(new URL("./test/stubs/server-only.ts", import.meta.url)) },
  },
}

// O banco roda no Node (PGlite e node-postgres), não no jsdom das telas.
export default defineConfig({
  ...comum,
  test: {
    name: "banco",
    environment: "node",
    include: ["test/**/*.test.ts"],
    // Os testes no PostgreSQL de verdade (Docker) têm comando próprio: pnpm test:banco:postgres.
    exclude: ["test/postgres/**"],
    // Cada arquivo cria o próprio PGlite; subir o PostgreSQL embutido leva alguns segundos.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
})
