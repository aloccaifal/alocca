import { defineConfig } from "vitest/config"

// A conversão em PDF pelo Gotenberg do Docker (pnpm pdf:subir). Sem ele de pé,
// os testes são pulados, como os do PostgreSQL.
export default defineConfig({
  test: {
    name: "documentos-gotenberg",
    environment: "node",
    include: ["test/gotenberg/**/*.test.ts"],
    testTimeout: 60_000,
  },
})
