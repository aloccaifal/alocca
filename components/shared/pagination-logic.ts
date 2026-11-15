export type PaginaResultado<T = unknown> = {
  itens: T[]

  inicio: number
  fim: number
  total: number
  totalPaginas: number

  paginaAtual: number
}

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

export function faixaPaginacao<T>(pagina: PaginaResultado<T>): string {
  if (pagina.total === 0) return ""
  return `${pagina.inicio}–${pagina.fim} de ${pagina.total}`
}
