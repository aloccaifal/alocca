import type { FiltrosDaUrl } from "./map-view"

export type FormatoExporte = "pdf" | "xlsx" | "csv"
export type EscopoExporte = "completo" | "filtro"
/** O que filtra o mapa, pelo nome (para o nome do arquivo e o texto do escopo). */
export type FiltrosMapa = { bloco?: string; curso?: string; turno?: string }

const semAcento = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

const parte = (texto: string) =>
  semAcento(texto)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")

export function nomeDoArquivo({
  formato,
  escopo,
  filtros,
  semestre,
}: {
  formato: FormatoExporte
  escopo: EscopoExporte
  filtros: FiltrosMapa
  /** O código do semestre, como "2026.1". */
  semestre: string
}): string {
  const partes = [`mapa_salas_${semestre}`]
  if (escopo === "filtro") {
    for (const valor of [filtros.bloco, filtros.curso, filtros.turno]) {
      if (valor) partes.push(parte(valor))
    }
  }
  return `${partes.join("_")}.${formato}`
}

/** A rota que gera o mapa no servidor (A6), com os filtros pelos ids do banco: `/api/documentos/mapa?formato=pdf&bloco=1`. */
export function urlDoMapa(formato: FormatoExporte, filtros: FiltrosDaUrl): string {
  const busca = new URLSearchParams({ formato })
  if (filtros.blocoId !== undefined) busca.set("bloco", String(filtros.blocoId))
  if (filtros.cursoId !== undefined) busca.set("curso", String(filtros.cursoId))
  if (filtros.turnoId !== undefined) busca.set("turno", String(filtros.turnoId))
  return `/api/documentos/mapa?${busca}`
}
