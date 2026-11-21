import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"

const PADRAO = new URL("./horario-recorte.pdf", import.meta.url)

export function caminhoFixture(): string {
  return process.env.HORARIO_PDF ?? fileURLToPath(PADRAO)
}

export function fixtureDisponivel(): boolean {
  return existsSync(caminhoFixture())
}
