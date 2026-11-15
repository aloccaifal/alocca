import { afterEach, describe, expect, it } from "vitest"

import {
  excecoesAtuais,
  registrarExcecao,
  registrarRemanejamento,
  registrarTrocaPontual,
  remanejamentosAtuais,
  resetarEventualidades,
  trocasAtuais,
} from "./eventuality-store"

afterEach(resetarEventualidades)

/** 20/04/2026 é segunda-feira, depois de 15/04 (o dia de trabalho). */
const DIA = "2026-04-20"
/** 22/04/2026 é quarta da mesma semana. */
const DEPOIS = "2026-04-22"

const excecao = (faixas: number[], aTurnoTodo: boolean, data = DIA) => ({
  data,
  turma: "912C",
  turno: "Manhã" as const,
  tipo: "Aula que não vai ocorrer" as const,
  faixas,
  aTurnoTodo,
  motivo: "Atividade externa",
})

describe("registrarExcecao", () => {
  it("refuses the whole shift when one of its slots already has an eventuality", () => {
    expect(registrarExcecao(excecao([2], false)).ok).toBe(true)
    const recado = registrarExcecao(excecao([], true))
    expect(recado.ok).toBe(false)
    if (!recado.ok) expect(recado.motivo).toContain("2ª")
    expect(excecoesAtuais().filter((e) => e.data === DIA)).toHaveLength(1)
  })

  it("refuses the slot that already has its own eventuality", () => {
    expect(registrarExcecao(excecao([2], false)).ok).toBe(true)
    expect(registrarExcecao(excecao([2], false)).ok).toBe(false)
    expect(registrarExcecao(excecao([4], false)).ok).toBe(true)
  })

  it("refuses the slot that a room swap already took", () => {
    registrarTrocaPontual({
      turma: "912C",
      disciplina: "Biologia",
      data: DIA,
      turno: "Manhã",
      faixas: [1],
      de: "BPRI-1-24",
      para: "BPRI-1-11",
      motivo: "Projetor",
    })
    expect(registrarExcecao(excecao([1], false)).ok).toBe(false)
    expect(registrarExcecao(excecao([5], false)).ok).toBe(true)
  })

  it("refuses the slot that a move already reserved", () => {
    registrarRemanejamento({
      turma: "912C",
      disciplina: "Biologia",
      data: DIA,
      turno: "Manhã",
      faixa: 1,
      sala: "BPRI-1-24",
      dataDestino: DEPOIS,
      turnoDestino: "Manhã",
      faixaDestino: 3,
      salaDestino: "BPRI-1-11",
      motivo: "Congresso",
    })
    expect(registrarExcecao(excecao([3], false, DEPOIS)).ok).toBe(false)
    expect(trocasAtuais()).toHaveLength(0)
    expect(remanejamentosAtuais()).toHaveLength(1)
  })
})
