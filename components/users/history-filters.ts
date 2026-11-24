/** Os filtros do histórico de alterações moram na URL, junto da aba (UC50). Funções puras. */
import { historico } from "@aloca/contracts"

import { dataValida } from "@/components/shared/data-valida"

export type FiltrosDoHistorico = {
  usuarioId?: number
  entidade?: historico.Entidade
  acao?: historico.Acao
  /** A chave do registro, como aparece no histórico. */
  registroId?: string
  de?: string
  ate?: string
  pagina: number
}

type Busca = Record<string, string | string[] | undefined>

const primeiro = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor)

function positivo(texto: string | undefined): number | undefined {
  if (!texto || !/^\d+$/.test(texto)) return undefined
  const n = Number(texto)
  return Number.isSafeInteger(n) && n > 0 ? n : undefined
}

/** Os filtros da URL. O que não vale é ignorado; o período invertido fica só com o início. */
export function filtrosDoHistorico(busca: Busca): FiltrosDoHistorico {
  const usuarioId = positivo(primeiro(busca.usuario))
  const tipo = primeiro(busca.tipo)
  const entidade = tipo && Object.hasOwn(historico.ENTIDADES, tipo) ? (tipo as historico.Entidade) : undefined
  const textoDaAcao = primeiro(busca.acao)
  const acao = historico.ACOES.find((a) => a === textoDaAcao)
  const registroId = primeiro(busca.registro)?.trim() || undefined
  const de = primeiro(busca.de)
  const ate = primeiro(busca.ate)
  const deValido = dataValida(de) ? de : undefined
  const ateValido = dataValida(ate) && (!deValido || ate >= deValido) ? ate : undefined
  return {
    ...(usuarioId === undefined ? {} : { usuarioId }),
    ...(entidade ? { entidade } : {}),
    ...(acao ? { acao } : {}),
    ...(registroId ? { registroId } : {}),
    ...(deValido ? { de: deValido } : {}),
    ...(ateValido ? { ate: ateValido } : {}),
    pagina: positivo(primeiro(busca.pagina)) ?? 1,
  }
}

/** A busca da URL para os filtros, sem o `?`, sempre na aba do histórico. */
export function urlDoHistorico(filtros: FiltrosDoHistorico): string {
  const busca = new URLSearchParams({ aba: "historico" })
  if (filtros.usuarioId !== undefined) busca.set("usuario", String(filtros.usuarioId))
  if (filtros.entidade) busca.set("tipo", filtros.entidade)
  if (filtros.acao) busca.set("acao", filtros.acao)
  if (filtros.registroId) busca.set("registro", filtros.registroId)
  if (filtros.de) busca.set("de", filtros.de)
  if (filtros.ate) busca.set("ate", filtros.ate)
  if (filtros.pagina > 1) busca.set("pagina", String(filtros.pagina))
  return busca.toString()
}
