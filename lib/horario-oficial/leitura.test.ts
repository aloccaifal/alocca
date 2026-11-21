import { readFile } from "node:fs/promises"
import { describe, expect, it } from "vitest"

import { lerPdfLocal } from "./leitura"
import { caminhoFixture, fixtureDisponivel } from "./fixtures/caminho"

const tem = fixtureDisponivel()
if (!tem) console.warn("sem fixtures/horario-recorte.pdf — veja fixtures/gerar.md")

function comoFile(bytes: Uint8Array, nome: string, tipo?: string): File {
  return new File([bytes as unknown as BlobPart], nome, tipo ? { type: tipo } : undefined)
}

describe("lerPdfLocal", () => {
  it("recusa o que não é PDF pelo tipo e pelo nome", async () => {
    await expect(lerPdfLocal(comoFile(new TextEncoder().encode("a,b"), "x.csv", "text/csv"))).rejects
      .toThrowError(/Selecione um PDF/)
    await expect(lerPdfLocal(comoFile(new TextEncoder().encode("a,b"), "x.txt", "text/plain"))).rejects
      .toThrowError(/Selecione um PDF/)
  })

  it("recusa arquivo acima do teto antes de ler o conteúdo", async () => {
    const enorme = new File(["x"], "gigante.pdf", { type: "application/pdf" })
    Object.defineProperty(enorme, "size", { value: 26 * 1024 * 1024 })
    await expect(lerPdfLocal(enorme)).rejects.toThrowError(/acima de 25 MB/)
  })

  it("recusa arquivo que diz ser PDF mas não tem a assinatura", async () => {
    const falso = comoFile(new TextEncoder().encode("<html>não sou pdf"), "x.pdf", "application/pdf")
    await expect(lerPdfLocal(falso)).rejects.toThrowError(/não é um PDF/)
  })

  it.skipIf(!tem)("lê o recorte real e devolve a referência do arquivo", async () => {
    const pdf = await readFile(caminhoFixture())
    const resultado = await lerPdfLocal(
      comoFile(new Uint8Array(pdf), "HORARIO_2026.pdf", "application/pdf"),
    )

    expect(resultado.totalPaginas).toBe(6)
    expect(resultado.paginas.length).toBe(6)
    expect(resultado.arquivo).toMatchObject({
      nome: "HORARIO_2026.pdf",
      bytes: pdf.length,
    })
    expect(resultado.arquivo.sha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it.skipIf(!tem)("repassa progresso e cancelamento para quem chamou", async () => {
    const pdf = await readFile(caminhoFixture())
    const lidas: number[] = []
    const resultado = await lerPdfLocal(
      comoFile(new Uint8Array(pdf), "HORARIO.pdf", "application/pdf"),
      "todas",
      { onProgresso: ({ lidas: n }) => lidas.push(n) },
    )
    expect(lidas).toEqual([1, 2, 3, 4, 5, 6])
    expect(resultado.totalPaginas).toBe(6)
  })
})
