import { TODAS, type FiltroNeutro } from "../filtro-neutro"
import {
  ordemTurno,
  type Pendencia,
  type TipoPendenciaId,
  rotuloDoTipo,
  tipos,
} from "./pendencias-data"

/**
 * Regra da tela, pura: filtrar, contar, ordenar, paginar. Separada dos
 * componentes para poder ser testada sem React — é a mesma costura de
 * home/logic.ts.
 */

/**
 * Opção neutra dos filtros: "Todas" nos tipos, "Todos os X" nos selects. Vive
 * em `../filtro-neutro` porque Turmas usa o mesmo sentinela; reexportada para
 * quem já importa daqui.
 */
export { TODAS, type FiltroNeutro }

export type ColunaOrdenavel = "tipo" | "turma" | "curso" | "turno"
export type Ordem = { coluna: ColunaOrdenavel; direcao: "asc" | "desc" }

const colador = new Intl.Collator("pt-BR")

/**
 * Filtros de curso e turno. Os chips de tipo ficam de fora de propósito: é o
 * que permite mostrar em cada chip quantas pendências ele teria *com os outros
 * filtros já aplicados*, que é o que se espera de contagem facetada.
 */
export function filtrarPorCursoETurno(
  pendencias: Pendencia[],
  curso: string | FiltroNeutro,
  turno: string | FiltroNeutro,
): Pendencia[] {
  return pendencias.filter(
    (p) =>
      (curso === TODAS || p.curso === curso) &&
      (turno === TODAS || p.turno === turno),
  )
}

export function filtrarPorTipo(
  pendencias: Pendencia[],
  tipo: TipoPendenciaId | FiltroNeutro,
): Pendencia[] {
  if (tipo === TODAS) return pendencias
  return pendencias.filter((p) => p.tipo === tipo)
}

/**
 * Uma entrada por tipo, sempre: chip sem número ao lado é tela quebrada, então
 * tipo sem linha nesta seleção conta zero.
 */
export function contarPorTipo(
  pendencias: Pendencia[],
): Record<TipoPendenciaId, number> {
  const contagem = Object.fromEntries(
    tipos.map((t) => [t.id, 0]),
  ) as Record<TipoPendenciaId, number>
  for (const p of pendencias) contagem[p.tipo] += 1
  return contagem
}

/**
 * `null` é a ordem do fixture (a do protótipo). Curso vazio vai para o fim nos
 * dois sentidos: "—" não é um curso, não deve se fingir de "A…".
 */
export function emOrdem(
  pendencias: Pendencia[],
  ordem: Ordem | null,
): Pendencia[] {
  if (!ordem) return pendencias

  const sinal = ordem.direcao === "asc" ? 1 : -1
  /**
   * Turno não se ordena alfabeticamente: "Manhã, Tarde, Noite" é a ordem do
   * dia letivo, e é a que alguém procurando "a aula da noite" espera.
   */
  if (ordem.coluna === "turno") {
    return [...pendencias].sort(
      (a, b) =>
        (ordemTurno.indexOf(a.turno) - ordemTurno.indexOf(b.turno)) * sinal,
    )
  }

  const chave = (p: Pendencia): string =>
    ordem.coluna === "tipo"
      ? rotuloDoTipo(p.tipo)
      : ordem.coluna === "curso"
        ? (p.curso ?? "")
        : p[ordem.coluna]

  return [...pendencias].sort((a, b) => {
    if (ordem.coluna === "curso") {
      if (a.curso === null && b.curso !== null) return 1
      if (b.curso === null && a.curso !== null) return -1
    }
    return colador.compare(chave(a), chave(b)) * sinal
  })
}

/** Clique no cabeçalho: asc → desc → ordem natural do protótipo. */
export function proximaOrdem(
  atual: Ordem | null,
  coluna: ColunaOrdenavel,
): Ordem | null {
  if (!atual || atual.coluna !== coluna) return { coluna, direcao: "asc" }
  if (atual.direcao === "asc") return { coluna, direcao: "desc" }
  return null
}

export type PaginaResultado = {
  itens: Pendencia[]
  /** 1-based; 0 quando não há nada (a faixa miúda some junto). */
  inicio: number
  fim: number
  total: number
  totalPaginas: number
  /** A página pedida, já ajustada ao que existe. */
  paginaAtual: number
}

/**
 * Página pedida, ajustada ao tamanho do conjunto. Filtrar pode encolher a
 * lista abaixo da página em que se estava — devolver a última existente é
 * melhor que uma tela em branco, e evita o efeito que corrige estado depois.
 */
export function paginaDe(
  pendencias: Pendencia[],
  pagina: number,
  porPagina: number,
): PaginaResultado {
  const total = pendencias.length
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina))
  const paginaAtual = Math.min(Math.max(1, pagina), totalPaginas)
  const inicio = (paginaAtual - 1) * porPagina
  const itens = pendencias.slice(inicio, inicio + porPagina)

  return {
    itens,
    inicio: total === 0 ? 0 : inicio + 1,
    fim: inicio + itens.length,
    total,
    totalPaginas,
    paginaAtual,
  }
}

/** "15 pendências" / "1 pendência" — o número vem de dados, o texto também. */
export function rotuloTotalPendencias(quantidade: number): string {
  return quantidade === 1 ? "1 pendência" : `${quantidade} pendências`
}

/** "1–10 de 15"; nada quando o conjunto está vazio. */
export function faixaPaginacao(pagina: PaginaResultado): string {
  if (pagina.total === 0) return ""
  return `${pagina.inicio}–${pagina.fim} de ${pagina.total}`
}
