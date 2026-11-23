import { fileURLToPath } from "node:url"

import { defineConfig } from "vitest/config"

// Disputas entre duas gravações no PostgreSQL 18 do Docker (pnpm db:subir), que
// o PGlite, de conexão única, não mostra. Cada execução cria um banco temporário
// e o apaga no fim; o banco `aloca` não é tocado.
export default defineConfig({
  resolve: {
    // O `server-only` do npm lança erro fora do Next; nos testes, ele não faz nada.
    alias: { "server-only": fileURLToPath(new URL("./test/stubs/server-only.ts", import.meta.url)) },
  },
  test: {
    name: "servicos-postgres",
    environment: "node",
    include: ["test/postgres/**/*.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
})
