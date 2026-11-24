import "server-only"

import type { disponibilidade } from "@aloca/contracts"
import { eventualidadesDoPeriodo, listarSemestres, NaoEncontrado } from "@aloca/services"

import { type FiltrosDasExcecoes, TIPOS_DE_EXCECAO } from "@/components/bookings/exceptions-filters"
import { SEMESTRE_DE_TRABALHO } from "@/components/semesters/semester-data"
import { contextoDoUsuario } from "@/lib/server/contexto"

export type ExcecoesDoSemestre = {
  semestre: { codigo: string; inicio: string; fim: string }
  excecoes: disponibilidade.EventualidadeDaLista[]
  contagem: Record<FiltrosDasExcecoes["situacao"], number>
}

const EXCECAO = new Set<string>(TIPOS_DE_EXCECAO)

/**
 * As exceções por data do semestre de trabalho (UC35): turma fora e aula que não ocorre. O período da
 * tela fica preso ao semestre; as contagens das situações valem para os mesmos filtros.
 */
export async function lerExcecoes(filtros: FiltrosDasExcecoes): Promise<ExcecoesDoSemestre> {
  const ctx = await contextoDoUsuario()
  const { itens } = await listarSemestres(ctx, undefined)
  const linha = itens.find((s) => s.codigo === SEMESTRE_DE_TRABALHO)
  if (!linha) throw new NaoEncontrado(`Semestre ${SEMESTRE_DE_TRABALHO} não encontrado. Atualize a tela e tente de novo.`)
  const semestre = { codigo: linha.codigo, inicio: linha.inicio, fim: linha.fim }

  const de = filtros.de && filtros.de > semestre.inicio ? filtros.de : semestre.inicio
  const ate = filtros.ate && filtros.ate < semestre.fim ? filtros.ate : semestre.fim
  if (de > ate) return { semestre, excecoes: [], contagem: { ativas: 0, desfeitas: 0, todas: 0 } }

  const { eventualidades } = await eventualidadesDoPeriodo(ctx, {
    de,
    ate,
    ...(filtros.tipo ? { tipo: filtros.tipo } : {}),
    ...(filtros.busca ? { busca: filtros.busca } : {}),
  })
  const todas = eventualidades.filter((e) => EXCECAO.has(e.tipo))
  const ativas = todas.filter((e) => e.situacao === "ativa")
  const desfeitas = todas.filter((e) => e.situacao === "desfeita")
  return {
    semestre,
    excecoes: filtros.situacao === "todas" ? todas : filtros.situacao === "desfeitas" ? desfeitas : ativas,
    contagem: { ativas: ativas.length, desfeitas: desfeitas.length, todas: todas.length },
  }
}
