import { readFile } from "node:fs/promises"
import { describe, expect, it } from "vitest"
import { BYTES_LIMIT, isPdf, sha256Hex } from "../official-schedule/file"
import { fixturePath, fixtureAvailable } from "./fixtures/path"

describe("arquivo", () => {
  it("impoe teto de sanidade ao arquivo escolhido", () => {
    // O documento oficial tem ~1,4 MB; o teto existe para impedir um estouro de memória na aba,
    // não para barrar uso legítimo — por isso é folgado, e não o limite de um upload.
    expect(BYTES_LIMIT).toBe(25 * 1024 * 1024)
  })

  it("reconhece PDF pela assinatura", () => {
    expect(isPdf(new TextEncoder().encode("%PDF-1.7 rest of it"))).toBe(true)
    expect(isPdf(new TextEncoder().encode("PK office-open-xml"))).toBe(false)
    expect(isPdf(new Uint8Array([]))).toBe(false)
  })

  it("devolve sha256 estável de 64 hex", async () => {
    const bytes = new TextEncoder().encode("horário oficial")
    const um = await sha256Hex(bytes)
    const two = await sha256Hex(bytes)
    expect(um).toMatch(/^[0-9a-f]{64}$/)
    expect(um).toBe(two)
  })

  it.skipIf(!fixtureAvailable())("muda o hash quando muda o arquivo", async () => {
    const pdf = await readFile(fixturePath())
    const other = new Uint8Array([...pdf, 10])
    expect(await sha256Hex(pdf)).not.toBe(await sha256Hex(other))
  })
})
