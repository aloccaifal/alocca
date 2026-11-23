import type { mapa } from "@aloca/contracts"
import { describe, expect, it } from "vitest"

import { htmlDoDocumento, nomeDoArquivo, tabelaDoMapa } from "./export-logic"
import type { LinhaDaTabela } from "./map-view"

const turnos = [
  { id: 1, nome: "Manhã" },
  { id: 2, nome: "Tarde" },
  { id: 3, nome: "Noite" },
]
const curso = { id: 1, sigla: "EDI", nome: "Edificações" }
const celula = (turno: (typeof turnos)[number], parcial: Partial<mapa.CelulaDoMapa> = {}): mapa.CelulaDoMapa => ({
  turno,
  tipo: "livre",
  conteudo: "livre",
  turmas: [],
  usoFixo: null,
  destinacao: null,
  mudou: false,
  ...parcial,
})
const sala = (codigo: string, capacidade: number | null = 40) => ({ id: 1, codigo, tipo: "convencional" as const, capacidade })

const linhas: LinhaDaTabela[] = [
  {
    bloco: "Bloco Principal",
    sala: sala("BPRI-1-01"),
    celulas: [
      celula(turnos[0], { tipo: "turma", conteudo: "211C Manhã", turmas: [{ id: 1, nome: "211C Manhã", curso, quantidadeConsiderada: 45, acimaDaCapacidade: true }] }),
      celula(turnos[1], { tipo: "uso_fixo", conteudo: "Coral", usoFixo: { id: 1, atividade: "Coral" } }),
      celula(turnos[2]),
    ],
  },
  { bloco: "Bloco Principal", sala: sala("BPRI-1-02", null), celulas: turnos.map((t) => celula(t)) },
]

describe("nomeDoArquivo", () => {
  it("nomeia o mapa inteiro pelo semestre", () => {
    expect(nomeDoArquivo({ formato: "pdf", escopo: "completo", filtros: {}, semestre: "2026.1" })).toBe("mapa_salas_2026.1.pdf")
  })

  it("põe o filtro no nome da planilha filtrada", () => {
    expect(nomeDoArquivo({ formato: "csv", escopo: "filtro", filtros: { bloco: "Bloco Principal", curso: "Informática", turno: "Manhã" }, semestre: "2026.1" })).toBe(
      "mapa_salas_2026.1_bloco_principal_informatica_manha.csv",
    )
  })

  it("ignora o que não está filtrado", () => {
    expect(nomeDoArquivo({ formato: "csv", escopo: "filtro", filtros: { turno: "Noite" }, semestre: "2026.1" })).toBe("mapa_salas_2026.1_noite.csv")
  })
})

describe("tabelaDoMapa", () => {
  it("escreve uma coluna por turno quando nenhum turno foi escolhido", () => {
    const t = tabelaDoMapa({ linhas, turnos, porTurno: false })
    expect(t.colunas).toEqual(["Sala", "Cadeiras", "Manhã", "Tarde", "Noite"])
    expect(t.linhas[0]).toEqual(["BPRI-1-01", "40", "211C", "Coral", "livre"])
  })

  it("escreve as colunas do turno quando um turno foi escolhido", () => {
    const t = tabelaDoMapa({ linhas: linhas.map((l) => ({ ...l, celulas: [l.celulas[0]] })), turnos: [turnos[0]], porTurno: true })
    expect(t.colunas).toEqual(["Sala", "Cadeiras", "Turma", "Curso", "Alunos considerados", "Observação"])
    expect(t.linhas[0]).toEqual(["BPRI-1-01", "40", "211C", "Edificações", "45", "Acima da capacidade"])
  })

  it("sala sem capacidade informada fica com ?", () => {
    expect(tabelaDoMapa({ linhas, turnos, porTurno: false }).linhas[1][1]).toBe("?")
  })
})

describe("htmlDoDocumento", () => {
  const doc = htmlDoDocumento({
    titulo: "Salas · Turmas",
    escopo: "TODOS OS BLOCOS",
    versao: 3,
    geradaEm: "15/11/2026",
    tabela: tabelaDoMapa({ linhas, turnos, porTurno: false }),
  })

  it("leva a instituição, o escopo e a versão", () => {
    expect(doc).toContain("INSTITUTO FEDERAL DE ALAGOAS · CAMPUS MACEIÓ")
    expect(doc).toContain("Departamento de Apoio Acadêmico")
    expect(doc).toContain("TODOS OS BLOCOS")
    expect(doc).toContain("Versão 3 · gerada em 15/11/2026")
  })

  it("sem versão divulgada, diz que não há", () => {
    const sem = htmlDoDocumento({ titulo: "Salas", escopo: "", versao: null, geradaEm: "15/11/2026", tabela: { colunas: ["Sala"], linhas: [] } })
    expect(sem).toContain("Sem versão divulgada · gerada em 15/11/2026")
  })

  it("é um documento imprimível com a tabela dentro", () => {
    expect(doc.startsWith("<!doctype html>")).toBe(true)
    expect(doc).toContain("<table>")
    expect(doc).toContain("BPRI-1-01")
    expect(doc).toContain("@page")
  })

  it("escapa o que vem dos dados", () => {
    const sujo = htmlDoDocumento({ titulo: "Salas", escopo: "", versao: 1, geradaEm: "15/11/2026", tabela: { colunas: ["Sala"], linhas: [["<img src=x onerror=1>"]] } })
    expect(sujo).not.toContain("<img src=x")
    expect(sujo).toContain("&lt;img")
  })
})
