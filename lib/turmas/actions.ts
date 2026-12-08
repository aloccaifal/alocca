"use server"

import type { alocacao, historico, ListaPaginada } from "@aloca/contracts"
import {
  ajustarSalaDaDisciplina,
  alocarSalaDeReferencia,
  alterarLimiteDaSobra,
  alterarAula,
  alterarDisciplina,
  alterarTurma,
  type Contexto,
  detalharTurma,
  excluirAula,
  excluirDisciplina,
  excluirDisciplinaVazia,
  excluirTurma,
  historicoDoRegistro,
  incluirAula,
  incluirDisciplina,
  incluirTurma,
  listarTurmas,
  NaoEncontrado,
  previaDaAlocacao,
  previaDaTroca,
  previaDoAjuste,
  registrarEstimativa,
  salasParaAjuste,
  trocarDisciplinaDaAula,
  trocarSalaAPartirDe,
} from "@aloca/services"
import type { PedidoDePrevia } from "@/components/allocation/acoes"
import type { PropostaDoBanco } from "@/components/classes/acoes"
import { semestreDaTelaId } from "@/lib/server/contexto"
import { casarTurmas } from "./casar"
import { executarAcao, paraResultado, type Resultado } from "@/lib/server/resultado"

import { chaveDoNome } from "./nome"
import { hrefDaTurma } from "./url"

/** Inclui a turma no semestre de trabalho e devolve o endereço dela, para a tela seguir até lá. */
export async function incluirTurmaAction(
  entrada: Omit<alocacao.IncluirTurma, "semestreId">,
): Promise<Resultado<{ href: string }>> {
  return executarAcao(async (ctx) => {
    const semestreId = await semestreDaTelaId(ctx)
    const turma = await incluirTurma(ctx, { ...entrada, semestreId })
    return { href: hrefDaTurma(turma) }
  })
}

/** Nome, curso e reoferta da turma. O turno e o semestre não mudam: as aulas estão nas faixas deles. */
export async function alterarTurmaAction(e: alocacao.AlterarTurma): Promise<Resultado<{ href: string }>> {
  // O nome está no endereço: a tela segue para o endereço novo.
  return executarAcao(async (ctx) => ({ href: hrefDaTurma(await alterarTurma(ctx, e)) }))
}

/**
 * Exclui a turma incluída à mão. Sem o `refresh`: a página da turma excluída não tem mais o
 * que ler; a tela segue para a lista, que é lida de novo na chegada.
 */
export async function excluirTurmaAction(id: number): Promise<Resultado<void>> {
  return executarAcao((ctx) => excluirTurma(ctx, { id }), () => {})
}

/** As últimas alterações da turma, como o histórico do banco as registrou (UC47). É consulta. */
export async function historicoDaTurmaAction(id: number): Promise<Resultado<ListaPaginada<historico.EntradaDoHistorico>>> {
  return executarAcao((ctx) => historicoDoRegistro(ctx, { entidade: "turma", registroId: String(id), pagina: 1, porPagina: 50 }), () => {})
}

export async function registrarEstimativaAction(e: alocacao.RegistrarEstimativa): Promise<Resultado<alocacao.TurmaDetalhada>> {
  return executarAcao((ctx) => registrarEstimativa(ctx, e))
}

/**
 * Grava a estimativa de cada linha da planilha na turma do semestre de trabalho (o servidor casa
 * o nome, não confia no que a tela casou). A linha recusada entra em `recusadas` com o motivo e
 * não derruba as outras; a tela se atualiza uma vez só, no fim.
 */
export async function importarEstimativasAction(
  linhas: { turma: string; alunos: number }[],
): Promise<Resultado<{ gravadas: number; recusadas: { turma: string; motivo: string }[] }>> {
  return executarAcao(async (ctx) => {
    const semestreId = await semestreDaTelaId(ctx)
    const { itens } = await listarTurmas(ctx, { semestreId })
    const recusadas: { turma: string; motivo: string }[] = []
    let gravadas = 0
    for (const casada of casarTurmas(linhas, itens)) {
      if (casada.turmaId === undefined) {
        recusadas.push({ turma: casada.turma, motivo: casada.motivo })
        continue
      }
      try {
        await registrarEstimativa(ctx, { modo: "direta", turmaId: casada.turmaId, alunos: casada.alunos })
        gravadas++
      } catch (erro) {
        recusadas.push({ turma: casada.turma, motivo: paraResultado(erro).motivo })
      }
    }
    return { gravadas, recusadas }
  })
}

/** Com a quantidade acima da capacidade, a recusa vem com `regra: "RN25"`: a tela pede confirmação e reenvia. */
export async function ajustarSalaDaDisciplinaAction(e: alocacao.AjustarSalaDaDisciplina): Promise<Resultado<alocacao.SalaGravada>> {
  return executarAcao((ctx) => ajustarSalaDaDisciplina(ctx, e))
}

/**
 * O que o ajuste de sala da disciplina faria, sem gravar. Sem `aPartirDe`, `desde` é a primeira data
 * em que ele pode valer: o padrão e o mínimo da data na tela (RF086). É consulta: não atualiza a tela.
 */
export async function previaDoAjusteAction(e: Omit<alocacao.AjustarSalaDaDisciplina, "confirmarCapacidade">): Promise<Resultado<alocacao.PreviaDaSala>> {
  return executarAcao((ctx) => previaDoAjuste(ctx, e), () => {})
}

/** As salas para o ajuste da disciplina, na ordem das sugestões (RF043, RN29). É consulta: não atualiza a tela. */
export async function salasParaAjusteAction(e: alocacao.SalasParaAjuste): Promise<Resultado<alocacao.Sugestoes>> {
  return executarAcao((ctx) => salasParaAjuste(ctx, e), () => {})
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

/**
 * O limite da sobra de cadeiras (RF052). Vale para todo o sistema: a tela lê de novo, e a
 * situação das turmas já vem com o limite novo.
 */
export async function alterarLimiteDaSobraAction(e: alocacao.AlterarLimiteDaSobra): Promise<Resultado<alocacao.LimiteDaSobra>> {
  return executarAcao((ctx) => alterarLimiteDaSobra(ctx, e))
}

/** O que a alocação ou a troca faria, sem gravar (RN18): é consulta, então não atualiza a tela. */
export async function previaAction({ turmaId, salaId, aPartirDe }: PedidoDePrevia): Promise<Resultado<alocacao.PreviaDaSala>> {
  return executarAcao(
    (ctx) => (aPartirDe ? previaDaTroca(ctx, { turmaId, salaId, aPartirDe }) : previaDaAlocacao(ctx, { turmaId, salaId })),
    () => {},
  )
}

/** Acima da capacidade, a recusa vem com `regra: "RN25"`: a tela pede confirmação e reenvia. */
export async function alocarSalaAction(e: alocacao.DefinirSalaDeReferencia): Promise<Resultado<alocacao.SalaGravada>> {
  return executarAcao((ctx) => alocarSalaDeReferencia(ctx, e))
}

/** A troca a partir da data; antes dela, vale a sala antiga (RN23). */
export async function trocarSalaAction(e: alocacao.TrocarSala): Promise<Resultado<alocacao.SalaGravada>> {
  return executarAcao((ctx) => trocarSalaAPartirDe(ctx, e))
}

type Gravada = { motivoSemSala: alocacao.MotivoSemSala | null }

/**
 * Grava a aula da tela. Sem `disciplinaTurmaId`, a disciplina entra na turma primeiro; se a
 * aula dela for recusada, a disciplina recém-criada (vazia) sai, e a recusa vai à tela.
 * Sem `aulaId`, a aula é incluída; com `aulaId` e a mesma disciplina, alterada; com outra
 * disciplina, `trocarDisciplinaDaAula` termina a antiga e inclui a nova numa transação só.
 */
export async function salvarAulaAction(p: PropostaDoBanco): Promise<Resultado<Gravada>> {
  return executarAcao(async (ctx) => {
    if (p.disciplinaTurmaId !== undefined) return gravarAula(ctx, p, p.disciplinaTurmaId)

    const disciplinaTurmaId = await incluirNaTurma(ctx, p)
    try {
      return await gravarAula(ctx, p, disciplinaTurmaId)
    } catch (erro) {
      // Só se continua sem aula: outra pessoa pode ter gravado uma nela, e apagar levaria a dela junto.
      await tentar(() => excluirDisciplinaVazia(ctx, { id: disciplinaTurmaId }))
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

  const horario = { diaSemana: p.diaSemana, faixaIds: p.faixaIds }
  const atual = await aulaNaTurma(ctx, p.turmaId, p.aulaId)
  // Sem o laboratório na proposta, a aula fica com o que tem; com ele, troca (RF023).
  const laboratorio = p.laboratorioNoHorario === undefined ? {} : { laboratorioNoHorario: p.laboratorioNoHorario?.trim() || null }
  if (atual.disciplinaTurmaId === disciplinaTurmaId) {
    const mesmoLaboratorio =
      laboratorio.laboratorioNoHorario === undefined || laboratorio.laboratorioNoHorario === atual.aula.laboratorioNoHorario
    // Nada mudou: alterar terminaria a aula e criaria outra manual, e a aula do PDF deixaria
    // de acompanhar as próximas importações (a importação não mexe em aula feita à mão).
    if (mesmoHorario(atual.aula, horario) && mesmoLaboratorio) return { motivoSemSala: null }
    return semSala(await alterarAula(ctx, { id: p.aulaId, ...horario, ...laboratorio }))
  }
  // Num passo só no serviço: a antiga termina e a nova entra, ou, recusada, nada muda.
  return semSala(await trocarDisciplinaDaAula(ctx, { id: p.aulaId, disciplinaTurmaId, ...horario, ...laboratorio }))
}

/** A aula como está hoje, com a disciplina da turma que a tem. */
async function aulaNaTurma(
  ctx: Contexto,
  turmaId: number,
  aulaId: number,
): Promise<{ disciplinaTurmaId: number; aula: alocacao.AulaDaTurma }> {
  const turma = await detalharTurma(ctx, { id: turmaId })
  for (const d of turma.disciplinas) {
    const aula = d.aulas.find((a) => a.id === aulaId)
    if (aula) return { disciplinaTurmaId: d.id, aula }
  }
  throw new NaoEncontrado("A aula não está mais na turma. Atualize a tela.")
}

function mesmoHorario(aula: alocacao.AulaDaTurma, { diaSemana, faixaIds }: { diaSemana: number; faixaIds: number[] }): boolean {
  const atuais = new Set(aula.faixas.map((f) => f.id))
  const novas = new Set(faixaIds)
  return aula.diaSemana === diaSemana && atuais.size === novas.size && [...novas].every((f) => atuais.has(f))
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
