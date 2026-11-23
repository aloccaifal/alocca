import { describe, expect, it } from "vitest"

import type { Turma } from "../classes/classes-data"
import { pendenciasDasTurmas } from "./derive"

const turma = (parcial: Partial<Turma> = {}): Turma => ({
  id: "500x-manha",
  codigo: "500X",
  ingresso: false,
  curso: "Mecânica",
  turno: "Manhã",
  ...parcial,
})

const tiposDe = (turmas: Turma[]) => pendenciasDasTurmas(turmas).map((p) => p.tipo)

describe("pendenciasDasTurmas", () => {
  it("a aula sem sala do protótipo não entra na turma que veio do banco", () => {
    // 911C tem "Projeto Integrador" sem sala na lista fixa; a 911C do banco não tem.
    const doFixture = pendenciasDasTurmas([turma({ id: "911c-manha", codigo: "911C", sala: "BPRI-1-24", alunos: 30 })])
    expect(doFixture.some((p) => p.tipo === "aula-sem-sala")).toBe(true)
    const doBanco = pendenciasDasTurmas([turma({ id: "911c-manha", codigo: "911C", sala: "BPRI-1-24", alunos: 30, doBanco: true })])
    expect(doBanco.some((p) => p.tipo === "aula-sem-sala")).toBe(false)
  })

  it("pendência de choque no próprio PDF diz o motivo certo", () => {
    const [p] = pendenciasDasTurmas([], [
      { turma: "500X Manhã", disciplina: "Desenho", dia: "Segunda", faixas: [1], motivo: "choque_no_pdf", aulaManualId: null },
    ])
    expect(p.detalhe).toBe("Desenho, segunda-feira, 1ª aula: não entrou, o PDF põe outra aula da turma nessa faixa")
  })

  it("turma importada sem sala e sem estimativa tem as duas pendências", () => {
    const lista = pendenciasDasTurmas([turma()])
    expect(lista.map((p) => p.tipo)).toEqual(["turma-sem-sala", "sem-estimativa"])
    expect(lista[0]).toMatchObject({
      turma: "500X",
      curso: "Mecânica",
      turno: "Manhã",
      detalhe: "Nenhuma sala de referência na manhã",
      href: "/alocacao/turmas/500x-manha",
    })
  })

  it("turma com sala e estimativa que cabe não tem pendência", () => {
    expect(tiposDe([turma({ sala: "BPRI-1-24", alunos: 30 })])).toEqual([])
  })

  it("alocar a sala tira a turma de Turma sem sala", () => {
    expect(tiposDe([turma({ alunos: 30 })])).toEqual(["turma-sem-sala"])
    expect(tiposDe([turma({ alunos: 30, sala: "BPRI-1-24" })])).toEqual([])
  })

  it("turma com mais alunos que cadeiras fica acima da capacidade", () => {
    const [p] = pendenciasDasTurmas([turma({ sala: "BPRI-1-24", alunos: 500 })])
    expect(p.tipo).toBe("acima-capacidade")
    expect(p.detalhe).toMatch(/^500 alunos na BPRI-1-24 \(\d+ cadeiras\)$/)
  })

  it("aula sem sala escrita na turma vira pendência no turno da aula", () => {
    const [p] = pendenciasDasTurmas([
      turma({
        sala: "BPRI-1-24",
        alunos: 30,
        aulasSemSala: [
          {
            id: "aula-1",
            disciplina: "Física",
            quando: "quinta-feira, 1ª aula da tarde",
            motivo: "Contraturno",
            turno: "Tarde",
            dia: "Quinta",
            faixas: [1],
            alunos: null,
          },
        ],
      }),
    ])
    expect(p).toMatchObject({ tipo: "aula-sem-sala", turno: "Tarde", detalhe: "Física, quinta-feira, 1ª aula da tarde (contraturno)" })
  })

  it("aula do PDF que não entrou vira conflito com o horário, ligada à turma", () => {
    const lista = pendenciasDasTurmas([turma({ sala: "BPRI-1-24", alunos: 30 })], [
      { turma: "500X Manhã", disciplina: "Desenho", dia: "Segunda", faixas: [1, 2], motivo: "aula_manual", aulaManualId: 9 },
    ])
    expect(lista).toEqual([
      expect.objectContaining({
        tipo: "conflito-horario",
        turma: "500X",
        turno: "Manhã",
        curso: "Mecânica",
        href: "/alocacao/turmas/500x-manha",
        detalhe: "Desenho, segunda-feira, 1ª e 2ª aula: não entrou, a turma tem aula feita à mão nesse horário ou nessa disciplina",
      }),
    ])
  })

  it("ids não se repetem", () => {
    const lista = pendenciasDasTurmas([turma(), turma({ id: "500x-tarde", turno: "Tarde" })])
    expect(new Set(lista.map((p) => p.id)).size).toBe(lista.length)
  })
})
