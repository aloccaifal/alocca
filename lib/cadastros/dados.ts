import "server-only"

import type { cadastros, semestres, vistoria } from "@aloca/contracts"
import {
  listarCursos,
  listarDisciplinasForaDaSala,
  listarItensVistoria,
  listarSemestres,
  listarTurmas,
  listarTurnos,
  NaoEncontrado,
  SemPermissao,
} from "@aloca/services"

import { contextoDoUsuario, semestreDaTelaId } from "@/lib/server/contexto"

/** Lê uma parte da tela; sem permissão na área dela, só aquela parte fica de fora (`null`). */
async function seDer<T>(ler: () => Promise<T>): Promise<T | null> {
  try {
    return await ler()
  } catch (erro) {
    if (erro instanceof SemPermissao) return null
    throw erro
  }
}

export type FaixasDoSemestre = {
  semestre: { id: number; codigo: string; situacao: semestres.Situacao }
  turnos: cadastros.TurnoComFaixas[]
}

/**
 * As abas de Cadastros além de salas e blocos: os cursos (com quantas turmas cada um tem no semestre da
 * tela), as faixas de horário do semestre de trabalho e do em preparação, as disciplinas fora da sala e o
 * catálogo de vistoria (UC03 a UC05).
 */
export async function lerCadastrosGerais(): Promise<{
  cursos: { itens: cadastros.CursoDaLista[]; turmasPorCurso: Record<number, number> } | null
  faixas: FaixasDoSemestre[] | null
  disciplinasFora: cadastros.DisciplinaForaDaSala[] | null
  itensVistoria: vistoria.ItemDoCatalogo[] | null
}> {
  const ctx = await contextoDoUsuario()
  const [cursos, turmas, faixas, disciplinasFora, itensVistoria] = await Promise.all([
    seDer(async () => (await listarCursos(ctx, undefined)).itens),
    seDer(async () => {
      // Num ambiente novo ainda não há semestre de trabalho, e as faixas do em preparação precisam abrir
      // para ele poder virar o de trabalho: sem semestre, nenhuma turma a contar.
      const semestreId = await semestreDaTelaId(ctx).catch((erro) => {
        if (erro instanceof NaoEncontrado) return null
        throw erro
      })
      return semestreId === null ? [] : (await listarTurmas(ctx, { semestreId })).itens
    }),
    seDer(async () => {
      const { itens } = await listarSemestres(ctx, undefined)
      // O de trabalho primeiro: é o que vale hoje; o em preparação é o que ainda dá para mudar.
      const alvos = (["de_trabalho", "em_preparacao"] as const).flatMap((situacao) => itens.filter((s) => s.situacao === situacao))
      return Promise.all(
        alvos.map(async (s) => ({
          semestre: { id: s.id, codigo: s.codigo, situacao: s.situacao },
          turnos: (await listarTurnos(ctx, { semestreId: s.id })).itens,
        })),
      )
    }),
    seDer(async () => (await listarDisciplinasForaDaSala(ctx, undefined)).itens),
    seDer(async () => (await listarItensVistoria(ctx, undefined)).itens),
  ])
  const turmasPorCurso: Record<number, number> = {}
  for (const t of turmas ?? []) turmasPorCurso[t.curso.id] = (turmasPorCurso[t.curso.id] ?? 0) + 1
  return { cursos: cursos ? { itens: cursos, turmasPorCurso } : null, faixas, disciplinasFora, itensVistoria }
}
