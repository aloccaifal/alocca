import { fileURLToPath } from "node:url"

import { defineConfig } from "vitest/config"

// Os documentos em PDF de verdade, pelo Gotenberg do Docker (pnpm pdf:subir),
// contra o PGlite com a semente de demonstração. Sem o Gotenberg de pé, os
// testes são pulados, como os do PostgreSQL.
export default defineConfig({
  resolve: {
    // O `server-only` do npm lança erro fora do Next; nos testes, ele não faz nada.
    alias: { "server-only": fileURLToPath(new URL("./test/stubs/server-only.ts", import.meta.url)) },
  },
  test: {
    name: "servicos-gotenberg",
    environment: "node",
    include: ["test/gotenberg/**/*.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
})
