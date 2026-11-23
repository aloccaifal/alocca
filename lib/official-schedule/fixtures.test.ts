import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { describe, expect, it } from "vitest"
import { fixturePath, fixtureAvailable } from "./fixtures/path"

const has = fixtureAvailable()
if (!has) console.warn("sem fixtures/schedule-excerpt.pdf — veja fixtures/generate.md")

describe.skipIf(!has)("fixture do horário", () => {
  it("tem as 6 páginas do recorte descrito em fixtures/generate.md", async () => {
    const doc = await getDocument({
      data: new Uint8Array(await readFile(fixturePath())),
      isEvalSupported: false,
    }).promise
    expect(doc.numPages).toBe(6)
    await doc.destroy()
  })
})

describe("caminho do fixture", () => {
  it("cai no recorte local quando HORARIO_PDF não está definido", () => {
    const stored = process.env.HORARIO_PDF
    delete process.env.HORARIO_PDF
    expect(fixturePath()).toBe(
      fileURLToPath(new URL("./fixtures/schedule-excerpt.pdf", import.meta.url)),
    )
    if (stored) process.env.HORARIO_PDF = stored
  })

  it("HORARIO_PDF manda sobre o caminho padrão", () => {
    const stored = process.env.HORARIO_PDF
    process.env.HORARIO_PDF = "/tmp/outro-pdf.pdf"
    expect(fixturePath()).toBe("/tmp/outro-pdf.pdf")
    if (stored) process.env.HORARIO_PDF = stored
    else delete process.env.HORARIO_PDF
  })
})
