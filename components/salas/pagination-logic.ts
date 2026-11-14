/**
 * Paginação de tabela, genérica: as telas de pendências e de turmas paginam do
 * mesmo jeito, e a regra que importa é a correção da página quando o conjunto
 * encolhe. Vive fora das telas para não haver duas implementações da mesma
 * correção.
 */

export type PaginaResultado<T = unknown> = {
  itens: T[]
  /** 1-based; 0 quando não há nada (a faixa miúda some junto). */
  inicio: number
  fim: number
  total: number
  totalPaginas: number
  /** A página pedida, já ajustada ao que existe. */
  paginaAtual: number
}

/**
 * Página pedida, ajustada ao tamanho do conjunto. Filtrar pode encolher a lista
 * abaixo da página em que se estava — devolver a última existente é melhor que
 * uma tela em branco, e evita o efeito que corrige estado depois do render.
 */
export function paginaDe<T>(
  itens: T[],
  pagina: number,
  porPagina: number,
): PaginaResultado<T> {
  const total = itens.length
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina))
  const paginaAtual = Math.min(Math.max(1, pagina), totalPaginas)
  const inicio = (paginaAtual - 1) * porPagina
  const visiveis = itens.slice(inicio, inicio + porPagina)

  return {
    itens: visiveis,
    inicio: total === 0 ? 0 : inicio + 1,
    fim: inicio + visiveis.length,
    total,
    totalPaginas,
    paginaAtual,
  }
}

/** "1–10 de 21"; nada quando o conjunto está vazio. */
export function faixaPaginacao<T>(pagina: PaginaResultado<T>): string {
  if (pagina.total === 0) return ""
  return `${pagina.inicio}–${pagina.fim} de ${pagina.total}`
}
