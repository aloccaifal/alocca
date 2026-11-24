import type { disponibilidade } from "@aloca/contracts"
import { describe, expect, it } from "vitest"

import { celulaVisual } from "./agenda-view"

const turma = { id: 7, nome: "912C" }
const celula = (usos: disponibilidade.UsoNaAgenda[] = [], livrePor: disponibilidade.LiberacaoNaAgenda[] = []): disponibilidade.CelulaDaAgenda => ({ faixaId: 1, usos, livrePor })
const aula: disponibilidade.UsoNaAgenda = { tipo: "aula", aulaId: 5, turma, disciplina: "Física", origem: "horario_oficial" }

describe("celulaVisual", () => {
  it("aula: a turma, a disciplina e a aula para a eventualidade", () => {
    expect(celulaVisual(celula([aula]), null)).toMatchObject({ tipo: "aula", texto: "912C", detalhe: "Física", aula: { aulaId: 5, turma, disciplina: "Física" }, ocupada: true, maisUsos: 0 })
  })

  it("com mais de um uso, mostra o de maior prioridade e conta os outros (conflito)", () => {
    const reserva: disponibilidade.UsoNaAgenda = { tipo: "reserva", reservaId: 3, finalidade: "evento", responsavel: "Ana", participantesPrevistos: 20 }
    expect(celulaVisual(celula([aula, reserva]), null)).toMatchObject({ tipo: "reserva", texto: "Evento", detalhe: "Ana", reservaId: 3, maisUsos: 1 })
  })

  it("com reserva na mesma faixa, a reserva aparece mas a aula continua selecionável", () => {
    const reserva: disponibilidade.UsoNaAgenda = { tipo: "reserva", reservaId: 3, finalidade: "evento", responsavel: "Ana", participantesPrevistos: 20 }
    expect(celulaVisual(celula([reserva, aula]), null)).toMatchObject({ tipo: "reserva", reservaId: 3, aula: { aulaId: 5, turma, disciplina: "Física" } })
  })

  it("troca e remanejamento que chegam à sala são exceção, ocupada, com a eventualidade", () => {
    const troca: disponibilidade.UsoNaAgenda = { tipo: "troca_na_data", eventualidadeId: 9, turma, disciplina: "Física", salaDeOrigem: "BPRI-1-02", motivo: "x" }
    expect(celulaVisual(celula([troca]), null)).toMatchObject({ tipo: "excecao", eventualidadeId: 9, ocupada: true, detalhe: "Física · veio da BPRI-1-02" })
    const rem: disponibilidade.UsoNaAgenda = { tipo: "remanejamento", eventualidadeId: 10, turma, disciplina: "Física", de: { data: "2026-04-08", faixas: [] }, motivo: "x" }
    expect(celulaVisual(celula([rem]), null).detalhe).toBe("Física · remanejada de 08/04")
  })

  it("uso fixo e sala indisponível", () => {
    expect(celulaVisual(celula([{ tipo: "uso_fixo", usoFixoId: 1, atividade: "Coral" }]), null)).toMatchObject({ tipo: "fixo", texto: "Coral" })
    expect(celulaVisual(celula([{ tipo: "indisponivel", indisponibilidadeId: 1, motivo: "Obra" }]), null)).toMatchObject({ tipo: "indisponivel", detalhe: "Obra" })
  })

  it("faixa sem uso: a liberação diz por que está livre, e não está ocupada", () => {
    const v = celulaVisual(celula([], [{ tipo: "aula_nao_ocorre", eventualidadeId: 4, turma, disciplina: "Física", motivo: "x" }]), null)
    expect(v).toMatchObject({ tipo: "excecao", texto: "Aula não ocorre", eventualidadeId: 4, ocupada: false })
    expect(celulaVisual(celula([], [{ tipo: "aula_vaga", turma }]), null)).toMatchObject({ tipo: "vaga", texto: "Aula vaga" })
    expect(celulaVisual(celula([], [{ tipo: "turma_fora", eventualidadeId: 2, turma, motivo: "x" }]), null)).toMatchObject({ tipo: "fora", eventualidadeId: 2 })
  })

  it("livre; e em dia sem aula só a faixa sem uso vira 'dia sem aula'", () => {
    expect(celulaVisual(celula(), null)).toMatchObject({ tipo: "livre", texto: "Livre", ocupada: false })
    expect(celulaVisual(celula(), "Feriado")).toMatchObject({ tipo: "sem-aula", detalhe: "Feriado" })
    expect(celulaVisual(celula([{ tipo: "reserva", reservaId: 3, finalidade: "outra", responsavel: "Ana", participantesPrevistos: 5 }]), "Feriado").tipo).toBe("reserva")
  })
})
