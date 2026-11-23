import { defineConfig } from "vitest/config"

import { comum } from "./vitest.config"

// Testes no PostgreSQL 18 do Docker (pnpm db:subir): o que o PGlite, de conexão
// única, não mostra, como a disputa entre duas gravações. Cada execução cria um
// banco temporário e o apaga no fim; o banco `aloca` não é tocado.
export default defineConfig({
  ...comum,
  test: {
    name: "banco-postgres",
    environment: "node",
    include: ["test/postgres/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
})
