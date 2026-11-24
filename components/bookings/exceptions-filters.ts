/** Os filtros da lista de exceções por data moram na URL (UC35). Funções puras. */
import { dataValida } from "@/components/shared/data-valida"

/** As eventualidades que são exceção: liberam a sala sem levar a aula a outro lugar. */
export const TIPOS_DE_EXCECAO = ["turma_fora", "aula_nao_ocorre"] as const
export type TipoDeExcecao = (typeof TIPOS_DE_EXCECAO)[number]

export const ROTULO_DA_EXCECAO: Readonly<Record<TipoDeExcecao, string>> = {
  turma_fora: "Turma fora numa data",
  aula_nao_ocorre: "Aula que não vai ocorrer",
}

export type SituacaoDaExcecao = "ativas" | "desfeitas" | "todas"

export type FiltrosDasExcecoes = {
  situacao: SituacaoDaExcecao
  tipo?: TipoDeExcecao
  de?: string
  ate?: string
  /** Turma ou motivo. */
  busca?: string
}

type Busca = Record<string, string | string[] | undefined>

const primeiro = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor)

export function filtrosDasExcecoes(busca: Busca): FiltrosDasExcecoes {
  const situacao = primeiro(busca.situacao)
  const tipo = TIPOS_DE_EXCECAO.find((t) => t === primeiro(busca.tipo))
  const de = primeiro(busca.de)
  const ate = primeiro(busca.ate)
  const deValido = dataValida(de) ? de : undefined
  const ateValido = dataValida(ate) && (!deValido || ate >= deValido) ? ate : undefined
  const texto = primeiro(busca.q)?.trim()
  return {
    situacao: situacao === "desfeitas" || situacao === "todas" ? situacao : "ativas",
    ...(tipo ? { tipo } : {}),
    ...(deValido ? { de: deValido } : {}),
    ...(ateValido ? { ate: ateValido } : {}),
    ...(texto ? { busca: texto } : {}),
  }
}

/** A busca da URL para os filtros, sem o `?`. */
export function urlDasExcecoes(filtros: FiltrosDasExcecoes): string {
  const busca = new URLSearchParams()
  if (filtros.situacao !== "ativas") busca.set("situacao", filtros.situacao)
  if (filtros.tipo) busca.set("tipo", filtros.tipo)
  if (filtros.de) busca.set("de", filtros.de)
  if (filtros.ate) busca.set("ate", filtros.ate)
  if (filtros.busca) busca.set("q", filtros.busca)
  return busca.toString()
}
