/**
 * Datas do calendário, puras.
 *
 * Toda data do sistema entra e sai como ISO `aaaa-mm-dd`. O `T12:00:00` nos
 * parses não é enfeite: meia-noite em fuso negativo já viraria o dia anterior.
 */

import type { Turno } from "../classes/classes-data"
import { dias, type Dia } from "../classes/detail-data"
import { diasSemAula } from "./calendar-data"

const DIAS_LONGOS = [
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
  "domingo",
]

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
]

function paraData(iso: string) {
  return new Date(`${iso}T12:00:00`)
}

function paraIso(d: Date) {
  return d.toISOString().slice(0, 10)
}

/** 0 = segunda … 4 = sexta, 5 = sábado, 6 = domingo. */
export function indiceDoDia(iso: string): number {
  return (paraData(iso).getDay() + 6) % 7
}

export function diaLetivo(iso: string): boolean {
  return indiceDoDia(iso) <= 4
}

/** O nome curto da grade ("Quarta"); null em fim de semana, que não tem grade. */
export function nomeDoDia(iso: string): Dia | null {
  const i = indiceDoDia(iso)
  return i <= 4 ? dias[i] : null
}

export function diaSemAulaNa(iso: string) {
  return diasSemAula.find((d) => d.data === iso) ?? null
}

/** Segunda-feira da semana da data. */
export function segundaDaSemana(iso: string): string {
  const d = paraData(iso)
  d.setDate(d.getDate() - indiceDoDia(iso))
  return paraIso(d)
}

export function somarDias(iso: string, diasParaSomar: number): string {
  const d = paraData(iso)
  d.setDate(d.getDate() + diasParaSomar)
  return paraIso(d)
}

/**
 * Pula o fim de semana andando na direção pedida: sexta + 1 dia é segunda, não
 * sábado. É o que faz o "próximo dia" da agenda nunca parar num dia sem grade.
 */
export function proximoDiaLetivo(iso: string, passo: number): string {
  const nova = somarDias(iso, passo)
  const indice = indiceDoDia(nova)
  if (indice <= 4) return nova
  return somarDias(nova, passo > 0 ? 7 - indice : -(indice - 4))
}

/** 06/04/2026 → 2026-04-06. A vistoria guarda a janela de obra em data brasileira. */
export function isoDeDataBr(dataBr: string): string {
  const [dia, mes, ano] = dataBr.split("/")
  return `${ano}-${mes}-${dia}`
}

/** 15/04/2026 — como o protótipo escreve data em tabela e cabeçalho. */
export function rotuloData(iso: string): string {
  const [ano, mes, dia] = iso.split("-")
  return `${dia}/${mes}/${ano}`
}

/** quarta-feira, 15 de abril de 2026. */
export function rotuloDataLonga(iso: string): string {
  const d = paraData(iso)
  return `${DIAS_LONGOS[indiceDoDia(iso)]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`
}

/** 15/04 — para a lista de reservas, em que o ano é o mesmo em todas as linhas. */
export function rotuloDataCurta(iso: string): string {
  const [, mes, dia] = iso.split("-")
  return `${dia}/${mes}`
}

/** Ordinal da faixa: "2ª aula". */
export function ordinal(n: number): string {
  return `${n}ª`
}

export function antesDeOntem(iso: string, hoje: string): boolean {
  return iso < hoje
}

/** "1ª e 2ª aulas da manhã" — é assim que o sistema diz quando a aula é. */
export function rotuloFaixas(turno: Turno, faixas: number[]): string {
  if (!faixas.length) return "nenhuma faixa"
  const lista = [...faixas].sort((a, b) => a - b).map(ordinal).join(", ")
  return `${lista} aula${faixas.length > 1 ? "s" : ""} da ${turno.toLowerCase()}`
}
