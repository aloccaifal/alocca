import { readFile } from "node:fs/promises"
import { describe, expect, it, vi } from "vitest"

// A rota exige sessao; simulamos o Better Auth para o teste não precisar de banco.
vi.mock("next/headers", () => ({ headers: async () => new Headers() }))
vi.mock("@/lib/auth", () => ({
  autenticacao: () => ({ api: { getSession: async () => ({ user: { id: 1, ativo: true } }) } }),
}))

import { POST } from "@/app/api/horario-oficial/extrair/route"
import { converterPaginas } from "./conversor"
import { caminhoFixture, fixtureDisponivel } from "./fixtures/caminho"
import type { RespostaExtrair } from "@/components/schedule/pdf-logica"

const tem = fixtureDisponivel()
if (!tem) console.warn("sem fixtures/horario-recorte.pdf — veja fixtures/gerar.md")

async function extrair(paginas = "todas"): Promise<RespostaExtrair> {
  const pdf = await readFile(caminhoFixture())
  const resposta = await POST(
    new Request(`http://localhost/api/horario-oficial/extrair?paginas=${paginas}`, {
      method: "POST",
      headers: { "content-type": "application/pdf", "x-nome-arquivo": "HORARIO_2026.pdf" },
      body: new Uint8Array(pdf),
    }),
  )
  expect(resposta.status).toBe(200)
  return (await resposta.json()) as RespostaExtrair
}

describe.skipIf(!tem)("ponta a ponta: rota, extrator e conversor no recorte real", () => {
  it("converte o recorte em aulas do modelo, sem perder página", async () => {
    const extracao = await extrair()
    const resultado = converterPaginas(extracao.paginas)

    expect(extracao.arquivo.nome).toBe("HORARIO_2026.pdf")
    expect(resultado.aulas.length).toBeGreaterThan(40)

    // 6 páginas: 2 capas ignoradas, 1 curso não cadastrado, 3 turmas com aula ou grade vazia.
    expect(resultado.ignoradas.map((i) => i.pagina)).toEqual([1, 3])
    expect(resultado.turmasSemAula).toEqual(["LICENCIATURA EM QUÍMICA - 2º Período"])
    expect(resultado.problemas.every((p) => p.pagina === 5)).toBe(true)
    expect(resultado.problemas[0].motivo).toMatch(/não cadastrado/)

    // Toda aula que sai tem disciplina, docente e slot — nada de linha meia.
    for (const convertida of resultado.aulas) {
      expect(convertida.aula.disciplina.length).toBeGreaterThan(0)
      expect(convertida.aula.docente.length).toBeGreaterThan(0)
      expect(convertida.aula.faixa).toBeGreaterThanOrEqual(1)
      expect(["ok", "revisar"]).toContain(convertida.estado)
    }
  }, 60_000)

  it("mantem os dois turnos da pagina que os tem, como turmas distintas", async () => {
    const extracao = await extrair()
    const resultado = converterPaginas(extracao.paginas)
    const daTurma = resultado.aulas.filter((a) => a.aula.codigo === "211C")
    expect(new Set(daTurma.map((a) => a.aula.turno))).toEqual(new Set(["Manhã", "Tarde"]))
  }, 60_000)

  it("grava laboratorio no local e junta os dois grupos do mesmo slot", async () => {
    const extracao = await extrair()
    const resultado = converterPaginas(extracao.paginas)
    const noLab = resultado.aulas.find((a) => a.aula.local.startsWith("LAB."))
    expect(noLab?.aula.disciplina).toBe("DESENHO ARQUITETÔNICO I")
    // o documento divide a célula em dois grupos: os dois professores têm de sobreviver
    expect(noLab?.aula.docente).toBe("SDENISON DE ARAUJO / MARIA REGINA GONÇALVES")
    expect(noLab?.aula.local).toBe("LAB. DESENHO 1 / LAB. DESENHO 2")
    expect(noLab?.estado).toBe("revisar")

    const fora = resultado.aulas.find((a) => a.aula.disciplina === "ESTUDO DAS ARTES")
    expect(fora?.aula.local).toBe("fora")
  }, 60_000)

  it("nenhuma chave de slot se repete: o que a conferencia mostra e o que a store guarda", async () => {
    const extracao = await extrair()
    const resultado = converterPaginas(extracao.paginas)
    const chaves = resultado.aulas.map(
      (a) => `${a.aula.codigo}|${a.aula.turno}|${a.aula.dia}|${a.aula.faixa}`,
    )
    expect(new Set(chaves).size).toBe(chaves.length)
  }, 60_000)

  it("so converte as paginas pedidas", async () => {
    const extracao = await extrair("2")
    expect(extracao.paginas.map((p) => p.pagina)).toEqual([2])
    expect(extracao.totalPaginas).toBe(6)
    expect(converterPaginas(extracao.paginas).aulas.length).toBeGreaterThan(0)
  }, 60_000)
})
