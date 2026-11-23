/*
  Os filtros das sugestões de sala (RF045) moram na URL: a página os lê de `searchParams` e
  pede ao serviço; a tela só reescreve a URL. Funções puras, para o servidor e o cliente.
*/

/** Os filtros já lidos: o `filtros` do pedido de sugestões, com os itens sempre presentes. */
export type Filtros = { blocoId?: number; capacidadeMinima?: number; itens: string[] }

type Busca = Record<string, string | string[] | undefined>

const primeiro = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor)

function positivo(valor: string | string[] | undefined): number | undefined {
  const texto = primeiro(valor)
  if (!texto || !/^\d+$/.test(texto)) return undefined
  const n = Number(texto)
  return Number.isSafeInteger(n) && n > 0 ? n : undefined
}

/** Os filtros da URL; o que não vale é ignorado, em vez de recusar a página. */
export function filtrosDaBusca(busca: Busca): Filtros {
  const brutos = busca.item === undefined ? [] : Array.isArray(busca.item) ? busca.item : [busca.item]
  const itens = [...new Set(brutos.map((i) => i.trim()).filter(Boolean))]
  const blocoId = positivo(busca.bloco)
  const capacidadeMinima = positivo(busca.capacidade)
  return {
    ...(blocoId === undefined ? {} : { blocoId }),
    ...(capacidadeMinima === undefined ? {} : { capacidadeMinima }),
    itens,
  }
}

/** A busca da URL para os filtros, sem o `?`; vazia quando nada filtra. */
export function buscaDosFiltros(filtros: Filtros): string {
  const busca = new URLSearchParams()
  if (filtros.blocoId !== undefined) busca.set("bloco", String(filtros.blocoId))
  if (filtros.capacidadeMinima !== undefined) busca.set("capacidade", String(filtros.capacidadeMinima))
  for (const item of filtros.itens) busca.append("item", item)
  return busca.toString()
}

export function temFiltro(filtros: Filtros): boolean {
  return filtros.blocoId !== undefined || filtros.capacidadeMinima !== undefined || filtros.itens.length > 0
}
