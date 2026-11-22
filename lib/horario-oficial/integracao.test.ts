import { readFile } from "node:fs/promises"
import { describe, expect, it } from "vitest"

import { converterPaginas } from "./conversor"
import { caminhoFixture, fixtureDisponivel } from "./fixtures/caminho"
import { extrairDocumento } from "./extrator"

const tem = fixtureDisponivel()
if (!tem) console.warn("sem fixtures/horario-recorte.pdf — veja fixtures/gerar.md")

// A extração passou a rodar no navegador; aqui ela roda no Node, sobre o mesmo recorte real,
// para a lógica de grade e a conversão continuarem provadas contra o documento de verdade.
async function extrair(paginas = "todas") {
  const pdf = await readFile(caminhoFixture())
  return extrairDocumento(new Uint8Array(pdf), paginas)
}

describe.skipIf(!tem)("ponta a ponta: extrator e conversor no recorte real", () => {
  it("converte o recorte em aulas do modelo, sem perder página", async () => {
    const extracao = await extrair()
    const resultado = converterPaginas(extracao.paginas)

    expect(extracao.totalPaginas).toBe(6)
    expect(resultado.aulas.length).toBeGreaterThan(40)

    // 6 páginas: 2 capas ignoradas, 1 curso não cadastrado, 1 grade vazia, o resto com aula.
    expect(resultado.ignoradas.map((i) => i.pagina)).toEqual([1, 3])
    // Toda turma do PDF chega à conferência — inclusive as que não viraram nenhuma aula.
    // Grade vazia de verdade: anunciada, sem nenhuma aula lida.
    const semAula = resultado.turmas.filter((t) => t.aulas.length === 0)
    expect(semAula.map((t) => t.codigo)).toEqual(["LICENCIATURA EM QUÍMICA - 2º Período"])
    // Curso faltando não é mais "sem aula": a grade é lida, e é isso que diz se vale cadastrar.
    const semCurso = resultado.turmas.filter((t) => t.cursoSigla === null)
    expect(semCurso.length).toBeGreaterThan(0)
    expect(semCurso.every((t) => t.aulas.length > 0)).toBe(true)
    // Os problemas de página são os dois tipos conhecidos: curso fora do cadastro e grade vazia.
    expect(resultado.problemas.every((p) => /não cadastrado|Grade vazia/.test(p.motivo))).toBe(true)
    expect(resultado.problemas.filter((p) => /não cadastrado/.test(p.motivo)).map((p) => p.pagina)).toEqual([5])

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
