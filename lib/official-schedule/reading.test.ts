import { readFile } from "node:fs/promises"
import { describe, expect, it } from "vitest"

import { readLocalPdf } from "../official-schedule/reading"
import { fixturePath, fixtureAvailable } from "./fixtures/path"

const has = fixtureAvailable()
if (!has) console.warn("sem fixtures/schedule-excerpt.pdf — veja fixtures/generate.md")

function asFile(bytes: Uint8Array, name: string, type?: string): File {
  return new File([bytes as unknown as BlobPart], name, type ? { type } : undefined)
}

describe("lerPdfLocal", () => {
  it("recusa o que não é PDF pelo tipo e pelo nome", async () => {
    await expect(readLocalPdf(asFile(new TextEncoder().encode("a,b"), "x.csv", "text/csv"))).rejects
      .toThrowError(/Selecione um PDF/)
    await expect(readLocalPdf(asFile(new TextEncoder().encode("a,b"), "x.txt", "text/plain"))).rejects
      .toThrowError(/Selecione um PDF/)
  })

  it("recusa arquivo acima do teto antes de ler o conteúdo", async () => {
    const huge = new File(["x"], "gigante.pdf", { type: "application/pdf" })
    Object.defineProperty(huge, "size", { value: 26 * 1024 * 1024 })
    await expect(readLocalPdf(huge)).rejects.toThrowError(/acima de 25 MB/)
  })

  it("recusa arquivo que diz ser PDF mas não tem a assinatura", async () => {
    const falseValue = asFile(new TextEncoder().encode("<html>não sou pdf"), "x.pdf", "application/pdf")
    await expect(readLocalPdf(falseValue)).rejects.toThrowError(/não é um PDF/)
  })

  it.skipIf(!has)("lê o recorte real e devolve a referência do arquivo", async () => {
    const pdf = await readFile(fixturePath())
    const result = await readLocalPdf(
      asFile(new Uint8Array(pdf), "HORARIO_2026.pdf", "application/pdf"),
    )

    expect(result.totalPages).toBe(6)
    expect(result.paginas.length).toBe(6)
    expect(result.arquivo).toMatchObject({
      nome: "HORARIO_2026.pdf",
      bytes: pdf.length,
    })
    expect(result.arquivo.sha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it.skipIf(!has)("repassa progresso e cancelamento para quem chamou", async () => {
    const pdf = await readFile(fixturePath())
    const parsed: number[] = []
    const result = await readLocalPdf(
      asFile(new Uint8Array(pdf), "HORARIO.pdf", "application/pdf"),
      "todas",
      { onProgress: ({ pagesRead: n }) => parsed.push(n) },
    )
    expect(parsed).toEqual([1, 2, 3, 4, 5, 6])
    expect(result.totalPages).toBe(6)
  })
})
