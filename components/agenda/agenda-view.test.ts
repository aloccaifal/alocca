import type { disponibilidade } from "@aloca/contracts"
import { describe, expect, it } from "vitest"

import { celulaVisual, corDaCelula, LEGENDA_DA_AGENDA } from "./agenda-view"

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

  it("RF068: separa a turma em laboratório da disciplina fora da sala (Educação Física ou Arte), pelo motivo do serviço", () => {
    const fora = (motivo: "laboratorio" | "disciplina_fora_da_sala" | "outra_sala" | "sem_sala", disciplina: string, sala: string | null = null) =>
      celulaVisual(celula([], [{ tipo: "turma_fora_da_sala", turma, disciplina, motivo, sala }]), null)
    expect(fora("laboratorio", "Programação Web", "BINF-1-02")).toMatchObject({ tipo: "laboratorio", texto: "Turma em laboratório", detalhe: "912C · Programação Web", ocupada: false })
    expect(fora("disciplina_fora_da_sala", "Educação Física")).toMatchObject({ tipo: "fora-da-sala", texto: "Educação Física", detalhe: "912C · fora da sala", ocupada: false })
    expect(fora("outra_sala", "Física", "BPRI-2-17")).toMatchObject({ tipo: "fora", texto: "Turma em outra sala", detalhe: "912C · BPRI-2-17" })
    expect(fora("sem_sala", "Física")).toMatchObject({ tipo: "fora", texto: "Aula sem sala", detalhe: "912C · Física" })
    expect(corDaCelula("laboratorio")).not.toBe(corDaCelula("fora-da-sala"))
  })
})

describe("corDaCelula (RF068)", () => {
  it("RF068: a aula tem uma cor por turno; os outros usos mantêm a cor do tipo", () => {
    expect(corDaCelula("aula", "Manhã")).toContain("bg-grade-manha")
    expect(corDaCelula("aula", "Tarde")).toContain("bg-grade-tarde")
    expect(corDaCelula("aula", "Noite")).toContain("bg-grade-noite")
    expect(new Set([corDaCelula("aula", "Manhã"), corDaCelula("aula", "Tarde"), corDaCelula("aula", "Noite")]).size).toBe(3)
    // O tipo de uso não muda com o turno.
    for (const tipo of ["laboratorio", "fora-da-sala", "vaga", "fixo", "reserva"] as const) expect(corDaCelula(tipo, "Manhã")).toBe(corDaCelula(tipo, "Noite"))
    expect(LEGENDA_DA_AGENDA.map((l) => l.rotulo)).toEqual(
      expect.arrayContaining(["Aula (cor do turno)", "Turma em laboratório", "Educação Física ou Arte", "Aula vaga", "Uso fixo", "Reserva"]),
    )
  })
})
