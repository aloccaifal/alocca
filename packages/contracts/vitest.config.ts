import { defineConfig } from "vitest/config"

// Os contratos rodam no Node: são só esquemas, sem tela nem banco.
export default defineConfig({
  test: {
    name: "contratos",
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
})
