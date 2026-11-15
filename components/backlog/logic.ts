import { TODAS, type FiltroNeutro } from "../shared/filter-neutral"
import {
  ordemTurno,
  type Pendencia,
  type TipoPendenciaId,
  rotuloDoTipo,
  tipos,
} from "./backlog-data"

export { TODAS, type FiltroNeutro }

export {
  faixaPaginacao,
  paginaDe,
  type PaginaResultado,
} from "../shared/pagination-logic"

export type ColunaOrdenavel = "tipo" | "turma" | "curso" | "turno"
export type Ordem = { coluna: ColunaOrdenavel; direcao: "asc" | "desc" }

const colador = new Intl.Collator("pt-BR")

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

export function contarPorTipo(
  pendencias: Pendencia[],
): Record<TipoPendenciaId, number> {
  const contagem = Object.fromEntries(
    tipos.map((t) => [t.id, 0]),
  ) as Record<TipoPendenciaId, number>
  for (const p of pendencias) contagem[p.tipo] += 1
  return contagem
}

export function emOrdem(
  pendencias: Pendencia[],
  ordem: Ordem | null,
): Pendencia[] {
  if (!ordem) return pendencias

  const sinal = ordem.direcao === "asc" ? 1 : -1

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

export function proximaOrdem(
  atual: Ordem | null,
  coluna: ColunaOrdenavel,
): Ordem | null {
  if (!atual || atual.coluna !== coluna) return { coluna, direcao: "asc" }
  if (atual.direcao === "asc") return { coluna, direcao: "desc" }
  return null
}

export function rotuloTotalPendencias(quantidade: number): string {
  return quantidade === 1 ? "1 pendência" : `${quantidade} pendências`
}
