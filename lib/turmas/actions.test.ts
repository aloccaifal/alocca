import type { alocacao } from "@aloca/contracts"
import { RegraRecusada } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({
  detalharTurma: vi.fn(),
  incluirDisciplina: vi.fn(),
  excluirDisciplina: vi.fn(),
  excluirDisciplinaVazia: vi.fn(),
  alterarDisciplina: vi.fn(),
  incluirAula: vi.fn(),
  alterarAula: vi.fn(),
  excluirAula: vi.fn(),
  trocarDisciplinaDaAula: vi.fn(),
  registrarEstimativa: vi.fn(),
  ajustarSalaDaDisciplina: vi.fn(),
}))
// A sala de referência fica fora de `servicos`: `ordem()` só olha as gravações da aula.
const sala = vi.hoisted(() => ({
  previaDaAlocacao: vi.fn(),
  previaDaTroca: vi.fn(),
  alocarSalaDeReferencia: vi.fn(),
  trocarSalaAPartirDe: vi.fn(),
}))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos, ...sala }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})), semestreDaTelaId: vi.fn(async () => 1) }))
vi.mock("next/cache", () => ({ refresh }))

import {
  ajustarSalaDaDisciplinaAction,
  alocarSalaAction,
  excluirDisciplinaAction,
  previaAction,
  registrarEstimativaAction,
  salvarAulaAction,
  trocarSalaAction,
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
  servicos.trocarDisciplinaDaAula.mockResolvedValue(gravada(null))
  servicos.excluirDisciplina.mockResolvedValue(turma())
  servicos.excluirDisciplinaVazia.mockResolvedValue(turma())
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
    expect(servicos.excluirDisciplinaVazia).toHaveBeenCalledWith({}, { id: 20 })
    expect(servicos.excluirDisciplina).not.toHaveBeenCalled()
    expect(ordem()).toEqual(["incluirDisciplina", "incluirAula", "excluirDisciplinaVazia"])
  })

  it("mesma disciplina: altera a aula", async () => {
    servicos.alterarAula.mockResolvedValue(gravada("turma_sem_sala"))
    const r = await salvarAulaAction({ ...proposta, aulaId: 100, disciplinaTurmaId: 10 })
    expect(r).toEqual({ ok: true, dados: { motivoSemSala: "turma_sem_sala" } })
    expect(servicos.alterarAula).toHaveBeenCalledWith({}, { id: 100, diaSemana: 2, faixaIds: [43], laboratorioNoHorario: null })
    expect(ordem()).toEqual(["alterarAula"])
  })

  it("RF023: mesma disciplina e mesmo horário em outro laboratório: altera a aula para o laboratório novo", async () => {
    const r = await salvarAulaAction({ ...proposta, aulaId: 100, disciplinaTurmaId: 10, diaSemana: 1, faixaIds: [41, 42], laboratorioNoHorario: "LAB. 1-02 (40)" })
    expect(r).toEqual({ ok: true, dados: { motivoSemSala: null } })
    expect(servicos.alterarAula).toHaveBeenCalledWith({}, { id: 100, diaSemana: 1, faixaIds: [41, 42], laboratorioNoHorario: "LAB. 1-02 (40)" })
    expect(ordem()).toEqual(["alterarAula"])
  })

  it("sem o laboratório na proposta, a aula fica com o que tem", async () => {
    const { turmaId, disciplina, docentes, diaSemana, faixaIds } = proposta
    await salvarAulaAction({ turmaId, disciplina, docentes, diaSemana, faixaIds, aulaId: 100, disciplinaTurmaId: 10 })
    expect(servicos.alterarAula).toHaveBeenCalledWith({}, { id: 100, diaSemana: 2, faixaIds: [43] })
  })

  it("mesma disciplina, mesmo dia e mesmas faixas: não grava nada (a aula do PDF não vira manual)", async () => {
    const r = await salvarAulaAction({ ...proposta, aulaId: 100, disciplinaTurmaId: 10, diaSemana: 1, faixaIds: [42, 41] })
    expect(r).toEqual({ ok: true, dados: { motivoSemSala: null } })
    expect(ordem()).toEqual([])
  })

  it("outra disciplina: troca a disciplina da aula num passo só, em qualquer horário", async () => {
    servicos.detalharTurma.mockResolvedValue(turma([biologia, robotica]))
    servicos.trocarDisciplinaDaAula.mockResolvedValue(gravada("sala_ocupada"))
    const r = await salvarAulaAction({ ...proposta, aulaId: 100, disciplinaTurmaId: 20, diaSemana: 1, faixaIds: [41] })
    expect(r).toEqual({ ok: true, dados: { motivoSemSala: "sala_ocupada" } })
    expect(servicos.trocarDisciplinaDaAula).toHaveBeenCalledWith({}, { id: 100, disciplinaTurmaId: 20, diaSemana: 1, faixaIds: [41], laboratorioNoHorario: null })
    expect(ordem()).toEqual(["trocarDisciplinaDaAula"])
  })

  it("RF023: outra disciplina e outro laboratório: a troca leva o laboratório novo junto", async () => {
    servicos.detalharTurma.mockResolvedValue(turma([biologia, robotica]))
    servicos.trocarDisciplinaDaAula.mockResolvedValue(gravada(null))
    await salvarAulaAction({ ...proposta, aulaId: 100, disciplinaTurmaId: 20, diaSemana: 1, faixaIds: [41], laboratorioNoHorario: "LAB. 1-02 (40)" })
    expect(servicos.trocarDisciplinaDaAula).toHaveBeenCalledWith({}, { id: 100, disciplinaTurmaId: 20, diaSemana: 1, faixaIds: [41], laboratorioNoHorario: "LAB. 1-02 (40)" })
  })

  it("a troca recusada não grava mais nada", async () => {
    servicos.detalharTurma.mockResolvedValue(turma([biologia, robotica]))
    servicos.trocarDisciplinaDaAula.mockRejectedValue(new RegraRecusada("A turma já tem aula de Física na segunda-feira nessa faixa."))
    const r = await salvarAulaAction({ ...proposta, aulaId: 100, disciplinaTurmaId: 20, diaSemana: 3, faixaIds: [43] })
    expect(r).toEqual({ ok: false, motivo: "A turma já tem aula de Física na segunda-feira nessa faixa." })
    expect(ordem()).toEqual(["trocarDisciplinaDaAula"])
    expect(refresh).not.toHaveBeenCalled()
  })

  it("aula trocada para uma disciplina nova: a disciplina entra antes e sai se a troca for recusada", async () => {
    servicos.trocarDisciplinaDaAula.mockRejectedValue(new RegraRecusada("Recusada."))
    const r = await salvarAulaAction({ ...proposta, aulaId: 100, disciplina: "Robótica" })
    expect(r).toEqual({ ok: false, motivo: "Recusada." })
    expect(ordem()).toEqual(["incluirDisciplina", "trocarDisciplinaDaAula", "excluirDisciplinaVazia"])
    expect(servicos.excluirDisciplinaVazia).toHaveBeenCalledWith({}, { id: 20 })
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

describe("sala de referência", () => {
  const previa = { precisaConfirmar: false } as alocacao.PreviaDaSala

  it("a prévia sem data é a da alocação, e não atualiza a tela", async () => {
    sala.previaDaAlocacao.mockResolvedValue(previa)
    const r = await previaAction({ turmaId: 3, salaId: 7 })
    expect(r).toEqual({ ok: true, dados: previa })
    expect(sala.previaDaAlocacao).toHaveBeenCalledWith({}, { turmaId: 3, salaId: 7 })
    expect(sala.previaDaTroca).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })

  it("a prévia com data é a da troca", async () => {
    sala.previaDaTroca.mockResolvedValue(previa)
    await previaAction({ turmaId: 3, salaId: 7, aPartirDe: "2026-12-01" })
    expect(sala.previaDaTroca).toHaveBeenCalledWith({}, { turmaId: 3, salaId: 7, aPartirDe: "2026-12-01" })
    expect(refresh).not.toHaveBeenCalled()
  })

  it("a prévia recusada devolve o motivo", async () => {
    sala.previaDaAlocacao.mockRejectedValue(new RegraRecusada("A 211C já está na BPRI-1-24."))
    expect(await previaAction({ turmaId: 3, salaId: 7 })).toEqual({ ok: false, motivo: "A 211C já está na BPRI-1-24." })
  })

  it("alocar grava pelo serviço e atualiza a tela", async () => {
    sala.alocarSalaDeReferencia.mockResolvedValue({ turma: turma(), semSala: [], tambemEm: null })
    const r = await alocarSalaAction({ turmaId: 3, salaId: 7, confirmarCapacidade: true })
    expect(r.ok).toBe(true)
    expect(sala.alocarSalaDeReferencia).toHaveBeenCalledWith({}, { turmaId: 3, salaId: 7, confirmarCapacidade: true })
    expect(refresh).toHaveBeenCalled()
  })

  it("alocar acima da capacidade devolve a RN25 sem atualizar", async () => {
    sala.alocarSalaDeReferencia.mockRejectedValue(new RegraRecusada("São 45 alunos para 40 cadeiras.", { regra: "RN25" }))
    const r = await alocarSalaAction({ turmaId: 3, salaId: 7 })
    expect(r).toEqual({ ok: false, motivo: "São 45 alunos para 40 cadeiras.", regra: "RN25" })
    expect(refresh).not.toHaveBeenCalled()
  })

  it("trocar leva a data ao serviço", async () => {
    sala.trocarSalaAPartirDe.mockResolvedValue({ turma: turma(), semSala: [], tambemEm: null })
    await trocarSalaAction({ turmaId: 3, salaId: 7, aPartirDe: "2026-12-01" })
    expect(sala.trocarSalaAPartirDe).toHaveBeenCalledWith({}, { turmaId: 3, salaId: 7, aPartirDe: "2026-12-01" })
    expect(refresh).toHaveBeenCalled()
  })
})
