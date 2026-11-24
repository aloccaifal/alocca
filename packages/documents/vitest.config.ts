import { defineConfig } from "vitest/config"

// Os documentos rodam no Node: HTML e planilhas, sem banco. A conversão em PDF
// pelo Gotenberg roda à parte (vitest.gotenberg.config.ts).
export default defineConfig({
  test: {
    name: "documentos",
    environment: "node",
    include: ["test/**/*.test.ts"],
    exclude: ["test/gotenberg/**"],
  },
})
