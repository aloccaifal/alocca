"use server"

import type { alocacao } from "@aloca/contracts"
import {
  ajustarSalaDaDisciplina,
  alterarAula,
  alterarDisciplina,
  type Contexto,
  detalharTurma,
  excluirAula,
  excluirDisciplina,
  incluirAula,
  incluirDisciplina,
  incluirTurma,
  NaoEncontrado,
  RegraRecusada,
  registrarEstimativa,
} from "@aloca/services"
import { refresh } from "next/cache"

import type { PropostaDoBanco } from "@/components/classes/acoes"
import { semestreDeTrabalhoId } from "@/lib/server/contexto"
import { executarAcao, paraResultado, type Resultado } from "@/lib/server/resultado"

import { chaveDoNome } from "./nome"
import { hrefDaTurma } from "./url"

/** Inclui a turma no semestre de trabalho e devolve o endereço dela, para a tela seguir até lá. */
export async function incluirTurmaAction(
  entrada: Omit<alocacao.IncluirTurma, "semestreId">,
): Promise<Resultado<{ href: string }>> {
  return executarAcao(async (ctx) => {
    const semestreId = await semestreDeTrabalhoId(ctx)
    const turma = await incluirTurma(ctx, { ...entrada, semestreId })
    return { href: hrefDaTurma(turma) }
  })
}

export async function registrarEstimativaAction(e: alocacao.RegistrarEstimativa): Promise<Resultado<alocacao.TurmaDetalhada>> {
  return executarAcao((ctx) => registrarEstimativa(ctx, e))
}

/** Com a quantidade acima da capacidade, a recusa vem com `regra: "RN25"`: a tela pede confirmação e reenvia. */
export async function ajustarSalaDaDisciplinaAction(e: alocacao.AjustarSalaDaDisciplina): Promise<Resultado<alocacao.SalaGravada>> {
  return executarAcao((ctx) => ajustarSalaDaDisciplina(ctx, e))
}

export async function alterarDisciplinaAction(e: alocacao.AlterarDisciplina): Promise<Resultado<alocacao.TurmaDetalhada>> {
  return executarAcao((ctx) => alterarDisciplina(ctx, e))
}

export async function excluirDisciplinaAction(id: number): Promise<Resultado<alocacao.TurmaDetalhada>> {
  return executarAcao((ctx) => excluirDisciplina(ctx, { id }))
}

export async function excluirAulaAction(aulaId: number): Promise<Resultado<void>> {
  return executarAcao((ctx) => excluirAula(ctx, { id: aulaId }))
}

type Gravada = { motivoSemSala: alocacao.MotivoSemSala | null }

/**
 * Grava a aula da tela. Sem `disciplinaTurmaId`, a disciplina entra na turma primeiro; se a
 * aula dela for recusada, a disciplina recém-criada (vazia) sai, e a recusa vai à tela.
 * Sem `aulaId`, a aula é incluída; com `aulaId` e a mesma disciplina, alterada; com outra
 * disciplina, ver `trocarDisciplina`.
 */
export async function salvarAulaAction(p: PropostaDoBanco): Promise<Resultado<Gravada>> {
  return executarAcao(async (ctx) => {
    if (p.disciplinaTurmaId !== undefined) return gravarAula(ctx, p, p.disciplinaTurmaId)

    const disciplinaTurmaId = await incluirNaTurma(ctx, p)
    try {
      return await gravarAula(ctx, p, disciplinaTurmaId)
    } catch (erro) {
      await tentar(() => excluirDisciplina(ctx, { id: disciplinaTurmaId }))
      throw erro
    }
  })
}

/** Inclui a disciplina na turma e acha o id dela na turma devolvida (o serviço compara o nome sem acento nem caixa). */
async function incluirNaTurma(ctx: Contexto, p: PropostaDoBanco): Promise<number> {
  const turma = await incluirDisciplina(ctx, { turmaId: p.turmaId, nome: p.disciplina, docentes: p.docentes, quantidadeAlunos: null })
  const nova = turma.disciplinas.find((d) => chaveDoNome(d.disciplina.nome) === chaveDoNome(p.disciplina))
  if (!nova) throw new NaoEncontrado("A disciplina não apareceu na turma. Atualize a tela.")
  return nova.id
}

async function gravarAula(ctx: Contexto, p: PropostaDoBanco, disciplinaTurmaId: number): Promise<Gravada> {
  const nova = { disciplinaTurmaId, diaSemana: p.diaSemana, faixaIds: p.faixaIds, laboratorioNoHorario: p.laboratorioNoHorario ?? null }
  if (p.aulaId === undefined) return semSala(await incluirAula(ctx, nova))

  const antiga = await aulaDaTurma(ctx, p.turmaId, p.aulaId)
  if (antiga.disciplinaTurmaId === disciplinaTurmaId) {
    return semSala(await alterarAula(ctx, { id: p.aulaId, diaSemana: p.diaSemana, faixaIds: p.faixaIds }))
  }
  return trocarDisciplina(ctx, antiga, nova)
}

type AulaAntiga = { id: number; disciplinaTurmaId: number; diaSemana: number; faixaIds: number[]; laboratorioNoHorario: string | null }

async function aulaDaTurma(ctx: Contexto, turmaId: number, aulaId: number): Promise<AulaAntiga> {
  const turma = await detalharTurma(ctx, { id: turmaId })
  for (const d of turma.disciplinas) {
    const aula = d.aulas.find((a) => a.id === aulaId)
    if (aula)
      return {
        id: aula.id,
        disciplinaTurmaId: d.id,
        diaSemana: aula.diaSemana,
        faixaIds: aula.faixas.map((f) => f.id),
        laboratorioNoHorario: aula.laboratorioNoHorario,
      }
  }
  throw new NaoEncontrado("A aula não está mais na turma. Atualize a tela.")
}

/**
 * A aula muda de disciplina: a da outra disciplina entra e a antiga sai, e a antiga só sai
 * se a nova gravou. Em outro horário, a nova entra primeiro. No mesmo horário isso não dá,
 * porque a nova chocaria com a antiga, que ainda está lá: a antiga sai primeiro e, se a
 * nova for recusada, volta como era (como aula nova, a partir de quando a mudança vale).
 */
async function trocarDisciplina(ctx: Contexto, antiga: AulaAntiga, nova: alocacao.IncluirAula): Promise<Gravada> {
  const mesmoHorario = antiga.diaSemana === nova.diaSemana && antiga.faixaIds.some((f) => nova.faixaIds.includes(f))

  if (!mesmoHorario) {
    const gravada = await incluirAula(ctx, nova)
    try {
      await excluirAula(ctx, { id: antiga.id })
    } catch (erro) {
      // A nova já está gravada: a tela relê para mostrá-la, e diz que a antiga ficou.
      refresh()
      throw new RegraRecusada(`A aula nova foi gravada, mas a antiga não saiu: ${paraResultado(erro).motivo}`)
    }
    return semSala(gravada)
  }

  await excluirAula(ctx, { id: antiga.id })
  try {
    return semSala(await incluirAula(ctx, nova))
  } catch (erro) {
    const { disciplinaTurmaId, diaSemana, faixaIds, laboratorioNoHorario } = antiga
    const devolvida = await tentar(() => incluirAula(ctx, { disciplinaTurmaId, diaSemana, faixaIds, laboratorioNoHorario }))
    refresh()
    if (!devolvida) {
      throw new RegraRecusada(`${paraResultado(erro).motivo} A aula antiga saiu e não deu para devolvê-la: inclua-a de novo.`)
    }
    throw erro
  }
}

function semSala({ motivoSemSala }: alocacao.AulaGravada): Gravada {
  return { motivoSemSala }
}

/** Desfaz o que já foi gravado; se não der, registra e segue, porque quem chamou já vai dizer a falha. */
async function tentar(fazer: () => Promise<unknown>): Promise<boolean> {
  try {
    await fazer()
    return true
  } catch (erro) {
    console.error(erro)
    return false
  }
}
