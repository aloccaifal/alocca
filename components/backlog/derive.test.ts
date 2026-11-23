import { describe, expect, it } from "vitest"

import { pendenciasDaImportacao } from "./derive"

const desenho = { turma: "211C Manhã", disciplina: "Desenho", dia: "Segunda", faixas: [1, 2], motivo: "aula_manual" as const, aulaManualId: 9 }

describe("pendenciasDaImportacao", () => {
  it("aula do PDF que não entrou vira conflito com o horário, ligada à turma pelo id", () => {
    expect(pendenciasDaImportacao([desenho], [{ id: 7, nome: "211C Manhã" }])).toEqual([
      {
        id: "conflito-horario-0-9",
        tipo: "conflito-horario",
        turma: "211C",
        curso: null,
        turno: "Manhã",
        href: "/alocacao/turmas/7-211c-manha",
        detalhe: "Desenho, segunda-feira, 1ª e 2ª aula: não entrou, a turma tem aula feita à mão nesse horário ou nessa disciplina",
      },
    ])
  })

  it("acha a turma sem ligar para maiúsculas e acentos", () => {
    const [p] = pendenciasDaImportacao([{ ...desenho, turma: "211c manha" }], [{ id: 7, nome: "211C Manhã" }])
    expect(p.href).toBe("/alocacao/turmas/7-211c-manha")
    expect(p.turma).toBe("211C")
  })

  it("não acha a turma do mesmo código em outro turno", () => {
    const [p] = pendenciasDaImportacao([desenho], [{ id: 8, nome: "211C Tarde" }])
    expect(p.href).toBeUndefined()
    expect(p).toMatchObject({ turma: "211C", turno: "Manhã" })
  })

  it("sem a turma no banco, fica sem link", () => {
    const [p] = pendenciasDaImportacao([desenho], [])
    expect(p.href).toBeUndefined()
  })

  it("ids não se repetem", () => {
    const lista = pendenciasDaImportacao([desenho, desenho], [])
    expect(new Set(lista.map((p) => p.id)).size).toBe(2)
  })

  it("choque no próprio PDF diz o motivo certo", () => {
    const [p] = pendenciasDaImportacao([{ ...desenho, faixas: [1], motivo: "choque_no_pdf", aulaManualId: null }], [])
    expect(p.detalhe).toBe("Desenho, segunda-feira, 1ª aula: não entrou, o PDF põe outra aula da turma nessa faixa")
  })
})
