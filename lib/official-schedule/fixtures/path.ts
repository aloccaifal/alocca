import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"

const DEFAULT = new URL("./schedule-excerpt.pdf", import.meta.url)

export function fixturePath(): string {
  return process.env.HORARIO_PDF ?? fileURLToPath(DEFAULT)
}

export function fixtureAvailable(): boolean {
  return existsSync(fixturePath())
}
