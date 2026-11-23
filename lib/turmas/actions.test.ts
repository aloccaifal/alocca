import type { alocacao } from "@aloca/contracts"
import { RegraRecusada } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({
  detalharTurma: vi.fn(),
  incluirDisciplina: vi.fn(),
  excluirDisciplina: vi.fn(),
  alterarDisciplina: vi.fn(),
  incluirAula: vi.fn(),
  alterarAula: vi.fn(),
  excluirAula: vi.fn(),
  registrarEstimativa: vi.fn(),
  ajustarSalaDaDisciplina: vi.fn(),
}))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDeTrabalhoId: vi.fn(async () => 1) }))
vi.mock("next/cache", () => ({ refresh }))

import {
  ajustarSalaDaDisciplinaAction,
  excluirDisciplinaAction,
  registrarEstimativaAction,
  salvarAulaAction,
} from "./actions"

/** A turma com uma disciplina (id 10) e uma aula dela na segunda, faixas 41 e 42. */
const turma = (disciplinas: alocacao.DisciplinaDaTurma[] = [biologia]) => ({ id: 3, disciplinas }) as alocacao.TurmaDetalhada
const aula = (id: number, diaSemana: number, faixaIds: number[]) =>
  ({ id, diaSemana, faixas: faixaIds.map((f) => ({ id: f })), laboratorioNoHorario: null }) as unknown as alocacao.AulaDaTurma
const biologia = { id: 10, disciplina: { id: 1, nome: "Biologia" }, docentes: [], quantidadeAlunos: null, aulas: [aula(100, 1, [41, 42])] }
const robotica = { id: 20, disciplina: { id: 5, nome: "Robótica" }, docentes: ["Ana"], quantidadeAlunos: null, aulas: [] }

const proposta = { turmaId: 3, disciplina: "Biologia", docentes: [], diaSemana: 2, faixaIds: [43], laboratorioNoHorario: null }
const gravada = (motivoSemSala: alocacao.MotivoSemSala | null) => ({ aula: {}, motivoSemSala })

/** A ordem em que os serviços de gravação foram chamados. */
const ordem = () =>
  Object.entries(servicos)
    .filter(([nome]) => nome !== "detalharTurma")
    .flatMap(([nome, fn]) => fn.mock.invocationCallOrder.map((n) => [n, nome] as const))
    .sort(([a], [b]) => a - b)
    .map(([, nome]) => nome)

beforeEach(() => {
  vi.clearAllMocks()
  servicos.detalharTurma.mockResolvedValue(turma())
  servicos.incluirAula.mockResolvedValue(gravada(null))
  servicos.alterarAula.mockResolvedValue(gravada(null))
  servicos.excluirAula.mockResolvedValue(undefined)
  servicos.excluirDisciplina.mockResolvedValue(turma())
  servicos.incluirDisciplina.mockResolvedValue(turma([biologia, robotica]))
})

describe("salvarAulaAction", () => {
  it("aula nova de disciplina da turma: só inclui a aula, e devolve o motivo sem sala", async () => {
    servicos.incluirAula.mockResolvedValue(gravada("sala_ocupada"))
    const r = await salvarAulaAction({ ...proposta, disciplinaTurmaId: 10 })
    expect(r).toEqual({ ok: true, dados: { motivoSemSala: "sala_ocupada" } })
    expect(servicos.incluirAula).toHaveBeenCalledWith({}, { disciplinaTurmaId: 10, diaSemana: 2, faixaIds: [43], laboratorioNoHorario: null })
    expect(ordem()).toEqual(["incluirAula"])
    expect(refresh).toHaveBeenCalled()
  })

  it("disciplina nova entra na turma antes da aula", async () => {
    const r = await salvarAulaAction({ ...proposta, disciplina: "robotica", docentes: ["Ana"] })
    expect(r.ok).toBe(true)
    expect(servicos.incluirDisciplina).toHaveBeenCalledWith({}, { turmaId: 3, nome: "robotica", docentes: ["Ana"], quantidadeAlunos: null })
    expect(servicos.incluirAula).toHaveBeenCalledWith({}, expect.objectContaining({ disciplinaTurmaId: 20 }))
    expect(ordem()).toEqual(["incluirDisciplina", "incluirAula"])
  })

  it("se a aula da disciplina nova é recusada, a falha aparece e a disciplina vazia sai", async () => {
    servicos.incluirAula.mockRejectedValue(new RegraRecusada("A turma já tem aula de Física na terça-feira nessa faixa."))
    const r = await salvarAulaAction({ ...proposta, disciplina: "Robótica" })
    expect(r).toEqual({ ok: false, motivo: "A turma já tem aula de Física na terça-feira nessa faixa." })
    expect(servicos.excluirDisciplina).toHaveBeenCalledWith({}, { id: 20 })
    expect(ordem()).toEqual(["incluirDisciplina", "incluirAula", "excluirDisciplina"])
  })

  it("mesma disciplina: altera a aula", async () => {
    servicos.alterarAula.mockResolvedValue(gravada("turma_sem_sala"))
    const r = await salvarAulaAction({ ...proposta, aulaId: 100, disciplinaTurmaId: 10 })
    expect(r).toEqual({ ok: true, dados: { motivoSemSala: "turma_sem_sala" } })
    expect(servicos.alterarAula).toHaveBeenCalledWith({}, { id: 100, diaSemana: 2, faixaIds: [43] })
    expect(ordem()).toEqual(["alterarAula"])
  })

  it("outra disciplina em outro horário: inclui a nova e só depois exclui a antiga", async () => {
    servicos.detalharTurma.mockResolvedValue(turma([biologia, robotica]))
    const r = await salvarAulaAction({ ...proposta, aulaId: 100, disciplinaTurmaId: 20 })
    expect(r.ok).toBe(true)
    expect(ordem()).toEqual(["incluirAula", "excluirAula"])
    expect(servicos.excluirAula).toHaveBeenCalledWith({}, { id: 100 })
  })

  it("a antiga não sai se a nova foi recusada", async () => {
    servicos.detalharTurma.mockResolvedValue(turma([biologia, robotica]))
    servicos.incluirAula.mockRejectedValue(new RegraRecusada("Recusada."))
    const r = await salvarAulaAction({ ...proposta, aulaId: 100, disciplinaTurmaId: 20 })
    expect(r).toEqual({ ok: false, motivo: "Recusada." })
    expect(servicos.excluirAula).not.toHaveBeenCalled()
  })

  /*
    No mesmo horário, a nova chocaria com a antiga, que ainda está lá. A antiga sai primeiro
    e, se a nova for recusada, volta como era.
  */
  it("outra disciplina no mesmo horário: tira a antiga, inclui a nova e devolve a antiga se a nova falhar", async () => {
    servicos.detalharTurma.mockResolvedValue(turma([biologia, robotica]))
    servicos.incluirAula.mockRejectedValueOnce(new RegraRecusada("Recusada.")).mockResolvedValueOnce(gravada(null))
    const r = await salvarAulaAction({ ...proposta, aulaId: 100, disciplinaTurmaId: 20, diaSemana: 1, faixaIds: [41] })
    expect(r).toEqual({ ok: false, motivo: "Recusada." })
    expect(ordem()).toEqual(["excluirAula", "incluirAula", "incluirAula"])
    expect(servicos.incluirAula).toHaveBeenLastCalledWith({}, { disciplinaTurmaId: 10, diaSemana: 1, faixaIds: [41, 42], laboratorioNoHorario: null })
    // A tela relê: a aula antiga voltou como aula nova.
    expect(refresh).toHaveBeenCalled()
  })

  it("outra disciplina no mesmo horário que grava não devolve nada", async () => {
    servicos.detalharTurma.mockResolvedValue(turma([biologia, robotica]))
    const r = await salvarAulaAction({ ...proposta, aulaId: 100, disciplinaTurmaId: 20, diaSemana: 1, faixaIds: [41] })
    expect(r.ok).toBe(true)
    expect(ordem()).toEqual(["excluirAula", "incluirAula"])
  })

  it("aula que já não está na turma é recusada sem gravar", async () => {
    const r = await salvarAulaAction({ ...proposta, aulaId: 999, disciplinaTurmaId: 10 })
    expect(r.ok).toBe(false)
    expect(ordem()).toEqual([])
  })
})

describe("as outras ações da turma", () => {
  it("estimativa vai ao serviço como veio", async () => {
    servicos.registrarEstimativa.mockResolvedValue(turma())
    const r = await registrarEstimativaAction({ modo: "direta", turmaId: 3, alunos: 32 })
    expect(r.ok).toBe(true)
    expect(servicos.registrarEstimativa).toHaveBeenCalledWith({}, { modo: "direta", turmaId: 3, alunos: 32 })
  })

  it("o ajuste de sala devolve a regra de capacidade, para a tela pedir confirmação", async () => {
    servicos.ajustarSalaDaDisciplina.mockRejectedValue(new RegraRecusada("São 45 alunos para 40 cadeiras.", { regra: "RN25" }))
    const r = await ajustarSalaDaDisciplinaAction({ disciplinaTurmaId: 10, salaId: 7 })
    expect(r).toEqual({ ok: false, motivo: "São 45 alunos para 40 cadeiras.", regra: "RN25" })
  })

  it("excluir disciplina passa o id", async () => {
    await excluirDisciplinaAction(10)
    expect(servicos.excluirDisciplina).toHaveBeenCalledWith({}, { id: 10 })
  })
})
