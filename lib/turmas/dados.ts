import "server-only"

import type { alocacao, cadastros } from "@aloca/contracts"
import { detalharTurma, listarCursos, listarTurmas, listarTurnos, NaoEncontrado } from "@aloca/services"

import { contextoDoUsuario, semestreDeTrabalhoId } from "@/lib/server/contexto"

/** O maior valor que cabe na coluna inteira de 32 bits do id da turma. */
const ID_MAXIMO = 2147483647

/** As turmas do semestre de trabalho, para a lista. */
export async function lerTurmasDoSemestre(): Promise<alocacao.TurmaDaLista[]> {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDeTrabalhoId(ctx)
  const { itens } = await listarTurmas(ctx, { semestreId })
  return itens
}

/** A turma com as disciplinas e aulas; `null` se não existe (ou se o id nem caberia no banco). */
export async function lerTurmaDetalhada(id: number): Promise<alocacao.TurmaDetalhada | null> {
  if (!Number.isInteger(id) || id < 1 || id > ID_MAXIMO) return null
  const ctx = await contextoDoUsuario()
  try {
    return await detalharTurma(ctx, { id })
  } catch (erro) {
    if (erro instanceof NaoEncontrado) return null
    throw erro
  }
}

/** As faixas de aula do turno, na ordem. */
export async function lerFaixasDoTurno(turnoId: number): Promise<cadastros.FaixaDoTurno[]> {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDeTrabalhoId(ctx)
  const { itens } = await listarTurnos(ctx, { semestreId })
  return itens.find((t) => t.id === turnoId)?.faixas ?? []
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
  const semestreId = await semestreDeTrabalhoId(ctx)
  const { itens } = await listarTurnos(ctx, { semestreId })
  return itens.map(({ id, nome }) => ({ id, nome }))
}
