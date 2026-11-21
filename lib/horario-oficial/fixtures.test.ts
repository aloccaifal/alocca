import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { describe, expect, it } from "vitest"
import { caminhoFixture, fixtureDisponivel } from "./fixtures/caminho"

const tem = fixtureDisponivel()
if (!tem) console.warn("sem fixtures/horario-recorte.pdf — veja fixtures/gerar.md")

describe.skipIf(!tem)("fixture do horário", () => {
  it("tem as 5 páginas que o plano espera", async () => {
    const doc = await getDocument({
      data: new Uint8Array(await readFile(caminhoFixture())),
      isEvalSupported: false,
    }).promise
    expect(doc.numPages).toBe(5)
    await doc.destroy()
  })
})

describe("caminho do fixture", () => {
  it("cai no recorte local quando HORARIO_PDF não está definido", () => {
    const guardado = process.env.HORARIO_PDF
    delete process.env.HORARIO_PDF
    expect(caminhoFixture()).toBe(
      fileURLToPath(new URL("./fixtures/horario-recorte.pdf", import.meta.url)),
    )
    if (guardado) process.env.HORARIO_PDF = guardado
  })

  it("HORARIO_PDF manda sobre o caminho padrão", () => {
    const guardado = process.env.HORARIO_PDF
    process.env.HORARIO_PDF = "/tmp/outro-pdf.pdf"
    expect(caminhoFixture()).toBe("/tmp/outro-pdf.pdf")
    if (guardado) process.env.HORARIO_PDF = guardado
    else delete process.env.HORARIO_PDF
  })
})
