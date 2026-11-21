import { readFile } from "node:fs/promises"
import { describe, expect, it } from "vitest"
import { LIMITE_BYTES, hePdf, sha256Hex } from "./arquivo"
import { caminhoFixture, fixtureDisponivel } from "./fixtures/caminho"

describe("arquivo", () => {
  it("aceita o limite em 8 MB", () => {
    expect(LIMITE_BYTES).toBe(8 * 1024 * 1024)
  })

  it("reconhece PDF pela assinatura", () => {
    expect(hePdf(new TextEncoder().encode("%PDF-1.7 rest of it"))).toBe(true)
    expect(hePdf(new TextEncoder().encode("PK office-open-xml"))).toBe(false)
    expect(hePdf(new Uint8Array([]))).toBe(false)
  })

  it("devolve sha256 estável de 64 hex", async () => {
    const bytes = new TextEncoder().encode("horário oficial")
    const um = await sha256Hex(bytes)
    const dois = await sha256Hex(bytes)
    expect(um).toMatch(/^[0-9a-f]{64}$/)
    expect(um).toBe(dois)
  })

  it.skipIf(!fixtureDisponivel())("muda o hash quando muda o arquivo", async () => {
    const pdf = await readFile(caminhoFixture())
    const outro = new Uint8Array([...pdf, 10])
    expect(await sha256Hex(pdf)).not.toBe(await sha256Hex(outro))
  })
})
