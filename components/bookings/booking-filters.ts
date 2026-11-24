/**
 * Os filtros da lista de reservas moram na URL: a página lê `searchParams`, pergunta ao serviço e a
 * tela só reescreve a URL. Funções puras, para o servidor e o cliente.
 */
import type { disponibilidade } from "@aloca/contracts"

import { dataValida } from "@/components/shared/data-valida"

export type FiltrosDeReservas = {
  situacao: disponibilidade.SituacaoDaReserva | "todas"
  busca?: string
  de?: string
  ate?: string
  turnoId?: number
  finalidade?: disponibilidade.Finalidade
  pagina: number
  porPagina: number
}

type Busca = Record<string, string | string[] | undefined>

export const TAMANHOS_DE_PAGINA = [10, 25, 50]
const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

function positivo(v: string | string[] | undefined): number | undefined {
  const t = primeiro(v)
  if (!t || !/^\d+$/.test(t)) return undefined
  const n = Number(t)
  return Number.isSafeInteger(n) && n > 0 ? n : undefined
}

const FINALIDADES: readonly string[] = ["aula_extra", "reposicao", "evento", "outra"]

/** Os filtros da URL; o que não vale é ignorado. Sem situação, só as ativas (como a tela sempre abriu). */
export function filtrosDaUrl(busca: Busca): FiltrosDeReservas {
  const situacao = primeiro(busca.situacao)
  const texto = primeiro(busca.busca)?.trim()
  const de = primeiro(busca.de)
  const ate = primeiro(busca.ate)
  const finalidade = primeiro(busca.finalidade)
  const turnoId = positivo(busca.turno)
  const porPagina = positivo(busca.porPagina)
  return {
    situacao: situacao === "cancelada" || situacao === "todas" ? situacao : "ativa",
    ...(texto ? { busca: texto } : {}),
    ...(dataValida(de) ? { de } : {}),
    ...(dataValida(ate) ? { ate } : {}),
    ...(turnoId === undefined ? {} : { turnoId }),
    ...(finalidade && FINALIDADES.includes(finalidade) ? { finalidade: finalidade as disponibilidade.Finalidade } : {}),
    pagina: positivo(busca.pagina) ?? 1,
    porPagina: porPagina && TAMANHOS_DE_PAGINA.includes(porPagina) ? porPagina : TAMANHOS_DE_PAGINA[0],
  }
}

/** Os filtros para a URL, sem o `?`: só o que foge do padrão. */
export function urlDosFiltros(f: FiltrosDeReservas): string {
  const url = new URLSearchParams()
  if (f.situacao !== "ativa") url.set("situacao", f.situacao)
  if (f.busca) url.set("busca", f.busca)
  if (f.de) url.set("de", f.de)
  if (f.ate) url.set("ate", f.ate)
  if (f.turnoId !== undefined) url.set("turno", String(f.turnoId))
  if (f.finalidade) url.set("finalidade", f.finalidade)
  if (f.pagina > 1) url.set("pagina", String(f.pagina))
  if (f.porPagina !== TAMANHOS_DE_PAGINA[0]) url.set("porPagina", String(f.porPagina))
  return url.toString()
}

/** O pedido ao serviço: "todas" não filtra a situação. */
export function pedidoDaLista(f: FiltrosDeReservas): disponibilidade.FiltrosDasReservas {
  return {
    ...(f.situacao === "todas" ? {} : { situacao: f.situacao }),
    ...(f.busca ? { busca: f.busca } : {}),
    ...(f.de ? { de: f.de } : {}),
    ...(f.ate ? { ate: f.ate } : {}),
    ...(f.turnoId === undefined ? {} : { turnoId: f.turnoId }),
    ...(f.finalidade ? { finalidade: f.finalidade } : {}),
    pagina: f.pagina,
    porPagina: f.porPagina,
  }
}

/** O que a tela de reservas abre já preenchido, vindo de Salas livres (`?nova=1&sala=…`). */
export type NovoPrefill = { sala?: string; data?: string; turno?: string; faixas: number[] }

export function prefillDaUrl(busca: Busca): NovoPrefill | undefined {
  if (primeiro(busca.nova) !== "1") return undefined
  const sala = primeiro(busca.sala)
  const data = primeiro(busca.data)
  const turno = primeiro(busca.turno)
  return {
    ...(sala ? { sala } : {}),
    ...(dataValida(data) ? { data } : {}),
    ...(turno ? { turno } : {}),
    faixas: [...new Set((primeiro(busca.faixas) ?? "").split(",").filter((f) => /^\d+$/.test(f)).map(Number).filter((n) => n > 0))].sort((a, b) => a - b),
  }
}
