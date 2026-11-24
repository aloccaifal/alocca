/**
 * Os documentos do mapa e da vistoria em PDF de verdade, pelo Gotenberg do
 * Docker (A6), com o conversor padrão dos serviços (`GOTENBERG_URL`). Roda com
 * `pnpm test:pdf`, com o Gotenberg de pé (`pnpm pdf:subir`); sem ele, os
 * testes são pulados.
 */
import { type Executor, schema } from "@aloca/database"
import { gotenbergDisponivel } from "@aloca/documents"
import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { gerarFormularioDeVistoria } from "../../src/inspection/printed-form"
import { exportarMapa, gerarPlacas } from "../../src/map/documents"
import { fixarHoje, usarBancoDeDemonstracao } from "../support"

const disponivel = await gotenbergDisponivel()
if (!disponivel) console.warn("Gotenberg fora do ar: os testes dos documentos em PDF foram pulados. Rode pnpm pdf:subir.")

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()
fixarHoje()

async function idDe(db: Executor, tabela: "semestre" | "bloco", valor: string) {
  const coluna = tabela === "semestre" ? schema.semestre.codigo : schema.bloco.sigla
  const t = schema[tabela]
  const [linha] = await db.select({ id: t.id }).from(t).where(eq(coluna, valor))
  return linha.id
}

const paginas = (pdf: Buffer) =>
  Math.max(...[...pdf.toString("latin1").matchAll(/\/Type\s*\/Pages\b[^]*?\/Count\s+(\d+)/g)].map((m) => Number(m[1])))

describe.skipIf(!disponivel)("documentos em PDF pelo Gotenberg", () => {
  it("exports the map, the signs of a block and the inspection form", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const semestreId = await idDe(db, "semestre", "2026.1")
      const blocoId = await idDe(db, "bloco", "BQUI")

      const mapa = await exportarMapa(ctx, { semestreId, formato: "pdf" })
      expect(mapa.conteudo.subarray(0, 5).toString("latin1")).toBe("%PDF-")

      // Uma placa por página (RF066).
      const placas = await gerarPlacas(ctx, { semestreId, blocoId })
      expect(paginas(placas.conteudo)).toBe(3)

      const formulario = await gerarFormularioDeVistoria(ctx, { semestreId, blocoId })
      expect(formulario.conteudo.subarray(0, 5).toString("latin1")).toBe("%PDF-")
    })
  })
})
