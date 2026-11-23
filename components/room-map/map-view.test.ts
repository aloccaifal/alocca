import type { mapa } from "@aloca/contracts"
import { describe, expect, it } from "vitest"

import { alunosDaCelula, buscaDosFiltros, dataEmDia, escopoDoMapa, filtrosDaBusca, linhasDoMapaDoBanco, observacaoDaCelula, resumoDoMapa, textoDaCelula } from "./map-view"

const curso = { id: 1, sigla: "EDI", nome: "Edificações" }
const turma = (id: number, nome: string, quantidadeConsiderada: number | null, acimaDaCapacidade = false): mapa.TurmaNoMapa => ({ id, nome, curso, quantidadeConsiderada, acimaDaCapacidade })
const celula = (parcial: Partial<mapa.CelulaDoMapa>): mapa.CelulaDoMapa => ({
  turno: { id: 1, nome: "Manhã" },
  tipo: "livre",
  conteudo: "livre",
  turmas: [],
  usoFixo: null,
  destinacao: null,
  mudou: false,
  ...parcial,
})

describe("célula do mapa", () => {
  it("a turma aparece pelo código, sem o turno que já é a coluna", () => {
    expect(textoDaCelula(celula({ tipo: "turma", conteudo: "211C Manhã, 311C Manhã", turmas: [turma(1, "211C Manhã", 30), turma(2, "311C Manhã", 25)] }))).toBe("211C, 311C")
  })

  it("uso fixo, curso destinado, laboratório e livre vêm como o serviço escreveu", () => {
    expect(textoDaCelula(celula({ tipo: "uso_fixo", conteudo: "Coral" }))).toBe("Coral")
    expect(textoDaCelula(celula({ tipo: "destinacao", conteudo: "EDIFICAÇÕES" }))).toBe("EDIFICAÇÕES")
    expect(textoDaCelula(celula({ tipo: "livre", conteudo: "livre" }))).toBe("livre")
  })

  it("os alunos somam as turmas; sem nenhuma quantidade, é desconhecido", () => {
    expect(alunosDaCelula(celula({ tipo: "turma", turmas: [turma(1, "A", 30), turma(2, "B", 25), turma(3, "C", null)] }))).toBe(55)
    expect(alunosDaCelula(celula({ tipo: "turma", turmas: [turma(1, "A", null)] }))).toBeNull()
    expect(alunosDaCelula(celula({}))).toBeNull()
  })

  it("a observação diz o tipo da célula, ou que a turma passa das cadeiras", () => {
    expect(observacaoDaCelula(celula({ tipo: "turma", turmas: [turma(1, "A", 50, true)] }))).toBe("Acima da capacidade")
    expect(observacaoDaCelula(celula({ tipo: "turma", turmas: [turma(1, "A", 20)] }))).toBe("")
    expect(observacaoDaCelula(celula({ tipo: "uso_fixo" }))).toBe("Uso fixo")
    expect(observacaoDaCelula(celula({ tipo: "destinacao" }))).toBe("Destinada ao curso")
    expect(observacaoDaCelula(celula({ tipo: "laboratorio" }))).toBe("Laboratório (horário oficial)")
    expect(observacaoDaCelula(celula({}))).toBe("")
  })
})

describe("resumo e datas", () => {
  it("resume a versão e as mudanças desde ela", () => {
    const base = { ultimaVersao: null, mudancasDesdeADivulgacao: null, situacao: "sem_versao" } as unknown as mapa.MapaDoSemestre
    expect(resumoDoMapa(base)).toEqual({ versaoAtual: null, mudancas: null, situacao: "sem_versao" })
    const com = {
      ultimaVersao: { id: 1, numero: 3 },
      mudancasDesdeADivulgacao: [{}, {}],
      situacao: "com_mudancas",
    } as unknown as mapa.MapaDoSemestre
    expect(resumoDoMapa(com)).toEqual({ versaoAtual: 3, mudancas: 2, situacao: "com_mudancas" })
  })

  it("a data vira dia/mês/ano, também a que vem com hora", () => {
    expect(dataEmDia("2026-03-02")).toBe("02/03/2026")
    expect(dataEmDia("2026-03-02T14:30:00.000Z")).toBe("02/03/2026")
  })

  it("o escopo nomeia o que filtra", () => {
    expect(escopoDoMapa({})).toBe("todos os blocos · todos os cursos · todos os turnos")
    expect(escopoDoMapa({ bloco: "Bloco Principal", turno: "Manhã" })).toBe("Bloco Principal · todos os cursos · Manhã")
  })

  it("as salas saem numa lista só, com o nome do bloco", () => {
    const sala = { id: 1, codigo: "BPRI-1-01", tipo: "convencional" as const, capacidade: 40 }
    const m = {
      blocos: [
        { bloco: { id: 1, sigla: "BPRI", nome: "Bloco Principal" }, andares: [{ andar: 0, linhas: [{ sala, celulas: [] }] }, { andar: 1, linhas: [{ sala: { ...sala, id: 2, codigo: "BPRI-1-02" }, celulas: [] }] }] },
      ],
    } as unknown as mapa.MapaDoSemestre
    expect(linhasDoMapaDoBanco(m).map((l) => [l.bloco, l.sala.codigo])).toEqual([["Bloco Principal", "BPRI-1-01"], ["Bloco Principal", "BPRI-1-02"]])
  })
})

describe("filtros na URL", () => {
  it("lê bloco, curso e turno pelo id", () => {
    expect(filtrosDaBusca({ bloco: "2", curso: "5", turno: "1" })).toEqual({ blocoId: 2, cursoId: 5, turnoId: 1 })
  })

  it("ignora o que não é um id, em vez de recusar a página", () => {
    expect(filtrosDaBusca({ bloco: "abc", curso: "0", turno: "-3" })).toEqual({})
    expect(filtrosDaBusca({ bloco: ["7", "8"] })).toEqual({ blocoId: 7 })
    expect(filtrosDaBusca({})).toEqual({})
  })

  it("escreve a busca só do que filtra", () => {
    expect(buscaDosFiltros({ blocoId: 2, turnoId: 1 })).toBe("bloco=2&turno=1")
    expect(buscaDosFiltros({})).toBe("")
  })
})

