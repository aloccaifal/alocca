/**
 * A conversão em PDF pelo Gotenberg do Docker (A6). Roda com `pnpm test:pdf`,
 * com o Gotenberg de pé (`pnpm pdf:subir`); sem ele, os testes são pulados.
 */
import { describe, expect, it } from "vitest"

import { gotenberg, gotenbergDisponivel, htmlDasPlacas, html, pagina } from "../../src"

const disponivel = await gotenbergDisponivel()
if (!disponivel) console.warn("Gotenberg fora do ar: os testes do PDF foram pulados. Rode pnpm pdf:subir.")

/** As páginas do PDF, pela árvore de páginas. */
export function paginasDoPdf(pdf: Buffer) {
  const contagens = [...pdf.toString("latin1").matchAll(/\/Type\s*\/Pages\b[^]*?\/Count\s+(\d+)/g)].map((m) => Number(m[1]))
  return Math.max(...contagens)
}

describe.skipIf(!disponivel)("Gotenberg", () => {
  it("turns the HTML into a PDF with the page size of the CSS", async () => {
    const pdf = await gotenberg()(pagina({ titulo: "Teste", orientacao: "paisagem", corpo: html`<p>Ação, informação e acentuação</p>` }))
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-")
    // A4 deitado: cerca de 842 x 595 pontos.
    const caixa = pdf.toString("latin1").match(/\/MediaBox\s*\[([^\]]+)\]/)?.[1].trim().split(/\s+/).map(Number)
    expect(caixa?.slice(2).map(Math.round)).toEqual([842, 595])
  })

  it("puts one sign per page", async () => {
    const placa = {
      sala: { codigo: "BPRI-1-03", bloco: "Bloco Principal", andar: 1, tipo: "convencional" as const, capacidade: 40 },
      semestre: "2026.1",
      dias: [1, 2, 3, 4, 5],
      turnos: [{ nome: "Manhã", faixas: [{ ordem: 1, inicio: "07:00", fim: "07:50", usos: [[], [], [], [], []] }] }],
    }
    const pdf = await gotenberg()(htmlDasPlacas({ placas: [placa, placa, placa], versaoDoMapa: null, geradasEm: "2026-11-22" }))
    expect(paginasDoPdf(pdf)).toBe(3)
  })

  it("keeps a crowded sign on one page (RF066)", async () => {
    const cheia = [1, 2, 3].map((n) => ({
      tipo: "aula" as const,
      disciplina: `Laboratório de Programação Orientada a Objetos ${n}`,
      docentes: ["Ana Beatriz Cavalcante", "Bruno Henrique Albuquerque", "Carla Regina Wanderley"],
      turma: `92${n}C`,
    }))
    const faixas = Array.from({ length: 6 }, (_, i) => ({ ordem: i + 1, inicio: "07:00", fim: "07:50", usos: [1, 2, 3, 4, 5].map((d) => (d % 2 === i % 2 ? cheia : [])) }))
    const placa = {
      sala: { codigo: "BINF-1-02", bloco: "Bloco de Informática", andar: 1, tipo: "laboratorio" as const, capacidade: 40 },
      semestre: "2026.1",
      dias: [1, 2, 3, 4, 5],
      turnos: ["Manhã", "Tarde", "Noite"].map((nome) => ({ nome, faixas })),
    }
    const pdf = await gotenberg()(htmlDasPlacas({ placas: [placa, placa], versaoDoMapa: null, geradasEm: "2026-11-22" }))
    expect(paginasDoPdf(pdf)).toBe(2)
  })
})
