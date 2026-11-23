import type { alocacao } from "@aloca/contracts"
import { describe, expect, it } from "vitest"

import { pendenciaDaTela } from "./server-adapter"

const doServico = (parcial: Partial<alocacao.Pendencia> = {}): alocacao.Pendencia => ({
  tipo: "turma_sem_sala",
  turma: { id: 7, nome: "211C Manhã" },
  curso: { sigla: "EDI", nome: "Edificações" },
  turno: "Manhã",
  detalhe: "2 aulas esperam a sala de referência",
  aulaId: null,
  eventualidade: null,
  ...parcial,
})

describe("pendenciaDaTela", () => {
  it("turma sem sala: nome sem o turno, curso pelo nome e link pelo id da turma", () => {
    expect(pendenciaDaTela(doServico())).toEqual({
      id: "turma_sem_sala-7-0",
      tipo: "turma-sem-sala",
      turma: "211C",
      curso: "Edificações",
      turno: "Manhã",
      detalhe: "2 aulas esperam a sala de referência",
      href: "/alocacao/turmas/7-211c-manha",
    })
  })

  it("acima da capacidade", () => {
    const p = pendenciaDaTela(doServico({ tipo: "acima_da_capacidade", detalhe: "45 alunos para 40 cadeiras na BPRI-2-17" }))
    expect(p).toMatchObject({ tipo: "acima-capacidade", id: "acima_da_capacidade-7-0", detalhe: "45 alunos para 40 cadeiras na BPRI-2-17" })
  })

  it("aula sem sala: o id leva a aula e o turno é o da aula", () => {
    const p = pendenciaDaTela(doServico({ tipo: "aula_sem_sala", aulaId: 31, turno: "Tarde", detalhe: "Física, quinta-feira, 1ª aula (contraturno)" }))
    expect(p).toMatchObject({ tipo: "aula-sem-sala", id: "aula_sem_sala-7-31", turno: "Tarde", href: "/alocacao/turmas/7-211c-manha" })
  })

  it("eventualidade sem ocorrência leva à agenda, não à turma", () => {
    const p = pendenciaDaTela(doServico({ tipo: "eventualidade_sem_ocorrencia", eventualidade: { id: 5, data: "2026-09-10" }, detalhe: "Aula de reposição sem sala" }))
    expect(p).toMatchObject({
      tipo: "eventualidade-sem-ocorrencia",
      id: "eventualidade_sem_ocorrencia-7-0-5",
      turma: "211C",
      href: "/salas/agenda",
    })
  })

  it("duas eventualidades da mesma turma têm ids diferentes", () => {
    const a = pendenciaDaTela(doServico({ tipo: "eventualidade_sem_ocorrencia", eventualidade: { id: 5, data: "2026-09-10" } }))
    const b = pendenciaDaTela(doServico({ tipo: "eventualidade_sem_ocorrencia", eventualidade: { id: 6, data: "2026-09-11" } }))
    expect(a.id).not.toBe(b.id)
    expect(a.id).toBe("eventualidade_sem_ocorrencia-7-0-5")
  })

  it("sem estimativa", () => {
    const p = pendenciaDaTela(doServico({ tipo: "sem_estimativa", turma: { id: 12, nome: "1º P de Gestão de Turismo Noite" }, turno: "Noite" }))
    expect(p).toMatchObject({
      tipo: "sem-estimativa",
      id: "sem_estimativa-12-0",
      turma: "1º P de Gestão de Turismo",
      turno: "Noite",
      href: "/alocacao/turmas/12-1-p-de-gestao-de-turismo-noite",
    })
  })
})
