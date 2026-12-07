import "server-only"

import type { alocacao, cadastros } from "@aloca/contracts"
import { detalharTurma, limiteDaSobra, listarCursos, listarTurmas, listarTurnos, NaoEncontrado, sugestoesDeSala } from "@aloca/services"
import { cache } from "react"

import { contextoDoUsuario, semestreDaTelaId } from "@/lib/server/contexto"

/** O maior valor que cabe na coluna inteira de 32 bits do id da turma. */
const ID_MAXIMO = 2147483647

/** As turmas do semestre de trabalho, para a lista. */
export async function lerTurmasDoSemestre(): Promise<alocacao.TurmaDaLista[]> {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDaTelaId(ctx)
  const { itens } = await listarTurmas(ctx, { semestreId })
  return itens
}

/**
 * A turma com as disciplinas e aulas; `null` se não existe (ou se o id nem caberia no banco).
 * Uma vez por requisição (`cache`): o título (generateMetadata) e a página leem a mesma turma.
 */
export const lerTurmaDetalhada = cache(async (id: number): Promise<alocacao.TurmaDetalhada | null> => {
  if (!Number.isInteger(id) || id < 1 || id > ID_MAXIMO) return null
  const ctx = await contextoDoUsuario()
  try {
    return await detalharTurma(ctx, { id })
  } catch (erro) {
    if (erro instanceof NaoEncontrado) return null
    throw erro
  }
})

/**
 * As salas para a sala de referência da turma, na ordem e com os motivos do serviço (RN29),
 * e as que ficam fora das sugestões, com os impedimentos (RN30).
 */
export async function lerSugestoes(
  turmaId: number,
  aPartirDe?: string,
  filtros: alocacao.FiltrosDeSala = {},
): Promise<alocacao.Sugestoes> {
  const ctx = await contextoDoUsuario()
  return sugestoesDeSala(ctx, { turmaId, aPartirDe, filtros })
}

/** Os turnos do semestre de trabalho com as faixas de aula, na ordem: o da turma e os de contraturno. */
export async function lerTurnosComFaixas(): Promise<cadastros.TurnoComFaixas[]> {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDaTelaId(ctx)
  const { itens } = await listarTurnos(ctx, { semestreId })
  return itens.map(({ id, nome, faixas }) => ({ id, nome, faixas }))
}

/** Os cursos ativos, para escolher o da turma nova. */
export async function lerCursos(): Promise<{ id: number; sigla: string; nome: string }[]> {
  const ctx = await contextoDoUsuario()
  const { itens } = await listarCursos(ctx, undefined)
  return itens.filter((c) => c.ativo).map(({ id, sigla, nome }) => ({ id, sigla, nome }))
}

/** Os turnos do semestre de trabalho (o id vem do banco, não do nome). */
export async function lerTurnos(): Promise<{ id: number; nome: string }[]> {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDaTelaId(ctx)
  const { itens } = await listarTurnos(ctx, { semestreId })
  return itens.map(({ id, nome }) => ({ id, nome }))
}

/**
 * O limite da sobra de cadeiras (RF052), em percentual da capacidade, e se quem entrou pode
 * alterá-lo: só quem altera a alocação.
 */
export async function lerLimiteDaSobra(): Promise<alocacao.LimiteDaSobra & { podeAlterar: boolean }> {
  const ctx = await contextoDoUsuario()
  const { percentual } = await limiteDaSobra(ctx, undefined)
  return { percentual, podeAlterar: ctx.permissoes.alocacao === "consultar_e_alterar" }
}
