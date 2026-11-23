/** Os filtros da tela de uso moram na URL: o tipo de sala e o bloco (id do banco). Funções puras. */

export type TipoDeSalaNoUso = "convencional" | "laboratorio"
export type FiltrosDoUso = { tipo: TipoDeSalaNoUso; blocoId?: number }

type Busca = Record<string, string | string[] | undefined>

const primeiro = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor)

/** Os filtros da URL; sem tipo válido, salas convencionais. O que não vale é ignorado. */
export function filtrosDaBusca(busca: Busca): FiltrosDoUso {
  const tipo = primeiro(busca.tipo) === "laboratorio" ? "laboratorio" : "convencional"
  const texto = primeiro(busca.bloco)
  const n = texto && /^\d+$/.test(texto) ? Number(texto) : 0
  return { tipo, ...(Number.isSafeInteger(n) && n > 0 ? { blocoId: n } : {}) }
}

/** A busca da URL para os filtros, sem o `?`. O tipo convencional é o padrão e não aparece. */
export function buscaDosFiltros(filtros: FiltrosDoUso): string {
  const busca = new URLSearchParams()
  if (filtros.tipo === "laboratorio") busca.set("tipo", "laboratorio")
  if (filtros.blocoId !== undefined) busca.set("bloco", String(filtros.blocoId))
  return busca.toString()
}
