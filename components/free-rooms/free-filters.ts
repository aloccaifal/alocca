/**
 * A busca de salas livres mora na URL: a página lê `searchParams` e pergunta ao serviço, e a tela só
 * reescreve a URL. Funções puras, para o servidor e o cliente.
 */
import type { cadastros } from "@aloca/contracts"

import { dataValida } from "@/components/shared/data-valida"

/** Numa data (RF071) ou num dia da semana, em todas as datas de um período (RF070). */
export type ModoDaBusca = "data" | "semana"

export type BuscaDeSalas = {
  /** Sem ele, a busca é numa data. */
  modo?: ModoDaBusca
  /** A data buscada, "2026-04-15"; sem ela a página usa hoje. */
  data?: string
  /** Na busca por dia da semana: 1 é segunda, 5 é sexta. */
  diaSemana?: number
  /** O período da busca por dia da semana; sem ele, o que resta do semestre. */
  de?: string
  ate?: string
  /** O turno pelo id do banco; sem ele, o primeiro. */
  turnoId?: number
  /** As faixas pela ordem dentro do turno (1 é a 1ª aula); sem elas, as duas primeiras. */
  faixas: number[]
  /** Cadeiras no mínimo: a sala com menos sai da lista (RF070). */
  cadeiras?: number
  tipo?: cadastros.TipoDeSala
  blocoId?: number
  itens: string[]
  /** A busca foi pedida (botão Buscar): só então a página consulta o serviço. */
  enviada?: boolean
}

/** Os dias da busca por dia da semana: os dias de aula regular do campus. */
export const DIAS_DA_BUSCA: readonly { dia: number; nome: string; plural: string }[] = [
  { dia: 1, nome: "Segunda", plural: "Segundas" },
  { dia: 2, nome: "Terça", plural: "Terças" },
  { dia: 3, nome: "Quarta", plural: "Quartas" },
  { dia: 4, nome: "Quinta", plural: "Quintas" },
  { dia: 5, nome: "Sexta", plural: "Sextas" },
]

export const ROTULO_DO_TIPO_DE_SALA: Readonly<Record<cadastros.TipoDeSala, string>> = {
  convencional: "Sala convencional",
  laboratorio: "Laboratório",
}

type Busca = Record<string, string | string[] | undefined>

const primeiro = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor)

function positivo(valor: string | string[] | undefined): number | undefined {
  const texto = primeiro(valor)
  if (!texto || !/^\d+$/.test(texto)) return undefined
  const n = Number(texto)
  return Number.isSafeInteger(n) && n > 0 ? n : undefined
}

function dataDa(valor: string | string[] | undefined): string | undefined {
  const texto = primeiro(valor)
  return dataValida(texto) ? texto : undefined
}

/** A busca da URL; o que não vale é ignorado, em vez de recusar a página. */
export function buscaDaUrl(busca: Busca): BuscaDeSalas {
  const itensBrutos = busca.item === undefined ? [] : Array.isArray(busca.item) ? busca.item : [busca.item]
  const faixas = [
    ...new Set(
      (primeiro(busca.faixas) ?? "")
        .split(",")
        .map((f) => f.trim())
        .filter((f) => /^\d+$/.test(f))
        .map(Number)
        .filter((n) => n > 0 && n < 100),
    ),
  ].sort((a, b) => a - b)
  const data = dataDa(busca.data)
  const de = dataDa(busca.de)
  const ate = dataDa(busca.ate)
  const dia = positivo(busca.dia)
  const diaSemana = DIAS_DA_BUSCA.some((d) => d.dia === dia) ? dia : undefined
  const turnoId = positivo(busca.turno)
  const cadeiras = positivo(busca.cadeiras)
  const tipo = primeiro(busca.tipo)
  const blocoId = positivo(busca.bloco)
  return {
    ...(primeiro(busca.modo) === "semana" ? { modo: "semana" as const } : {}),
    ...(data ? { data } : {}),
    ...(diaSemana === undefined ? {} : { diaSemana }),
    ...(de ? { de } : {}),
    ...(ate ? { ate } : {}),
    ...(turnoId === undefined ? {} : { turnoId }),
    faixas,
    ...(cadeiras === undefined ? {} : { cadeiras }),
    ...(tipo === "convencional" || tipo === "laboratorio" ? { tipo } : {}),
    ...(blocoId === undefined ? {} : { blocoId }),
    itens: [...new Set(itensBrutos.map((i) => i.trim()).filter(Boolean))],
    ...(primeiro(busca.buscar) === "1" ? { enviada: true } : {}),
  }
}

/** A busca da URL para a busca, sem o `?`; vazia quando nada foi escolhido. */
export function urlDaBusca(busca: BuscaDeSalas): string {
  const url = new URLSearchParams()
  if (busca.modo === "semana") url.set("modo", "semana")
  if (busca.data) url.set("data", busca.data)
  if (busca.diaSemana !== undefined) url.set("dia", String(busca.diaSemana))
  if (busca.de) url.set("de", busca.de)
  if (busca.ate) url.set("ate", busca.ate)
  if (busca.turnoId !== undefined) url.set("turno", String(busca.turnoId))
  if (busca.faixas.length) url.set("faixas", busca.faixas.join(","))
  if (busca.cadeiras !== undefined) url.set("cadeiras", String(busca.cadeiras))
  if (busca.tipo) url.set("tipo", busca.tipo)
  if (busca.blocoId !== undefined) url.set("bloco", String(busca.blocoId))
  for (const item of busca.itens) url.append("item", item)
  if (busca.enviada) url.set("buscar", "1")
  return url.toString()
}

/**
 * O período que a busca por dia da semana propõe: de hoje até o fim do semestre e, com hoje fora dele,
 * o semestre inteiro.
 */
export function periodoDaSemana(hoje: string, semestre: { inicio: string; fim: string }): { de: string; ate: string } {
  return { de: hoje >= semestre.inicio && hoje <= semestre.fim ? hoje : semestre.inicio, ate: semestre.fim }
}

/** O dia da semana da data, de 1 (segunda) a 7 (domingo). */
export function diaDaSemanaDe(iso: string): number {
  return new Date(`${iso}T12:00:00Z`).getUTCDay() || 7
}

/** O link para reservar a sala achada: a tela de reservas abre a nova reserva já preenchida. */
export function linkDeReserva({ sala, data, turno, faixas }: { sala: string; data: string; turno: string; faixas: number[] }): string {
  return `/salas/reservas?${new URLSearchParams({ nova: "1", sala, data, turno, faixas: faixas.join(",") }).toString()}`
}
