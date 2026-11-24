import type { Turno } from "../classes/classes-data"
import { dias, type Dia } from "../classes/detail-data"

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

export function nomeDiaSemana(iso: string): string {
  return DIAS_LONGOS[indiceDoDia(iso)]
}

function paraData(iso: string) {
  return new Date(`${iso}T12:00:00`)
}

function paraIso(d: Date) {
  const mes = `${d.getMonth() + 1}`.padStart(2, "0")
  const dia = `${d.getDate()}`.padStart(2, "0")
  return `${d.getFullYear()}-${mes}-${dia}`
}

export function indiceDoDia(iso: string): number {
  return (paraData(iso).getDay() + 6) % 7
}

export function isDataIso(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const [ano, mes, dia] = iso.split("-").map(Number)
  const d = new Date(Date.UTC(ano, mes - 1, dia))
  return (
    d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia
  )
}

export function diaLetivo(iso: string): boolean {
  return indiceDoDia(iso) <= 4
}

export function nomeDoDia(iso: string): Dia | null {
  const i = indiceDoDia(iso)
  return i <= 4 ? dias[i] : null
}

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

export function proximoDiaLetivo(iso: string, passo: number): string {
  const nova = somarDias(iso, passo)
  const indice = indiceDoDia(nova)
  if (indice <= 4) return nova
  return somarDias(nova, passo > 0 ? 7 - indice : -(indice - 4))
}

export function rotuloData(iso: string): string {
  const [ano, mes, dia] = iso.split("-")
  return `${dia}/${mes}/${ano}`
}

export function rotuloDataLonga(iso: string): string {
  const d = paraData(iso)
  return `${DIAS_LONGOS[indiceDoDia(iso)]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`
}

export function rotuloDataCurta(iso: string): string {
  const [, mes, dia] = iso.split("-")
  return `${dia}/${mes}`
}

export function ordinal(n: number): string {
  return `${n}ª`
}

export function antesDeOntem(iso: string, hoje: string): boolean {
  return iso < hoje
}

export function rotuloFaixas(turno: Turno, faixas: number[]): string {
  if (!faixas.length) return "nenhuma faixa"
  const lista = [...faixas].sort((a, b) => a - b).map(ordinal).join(", ")
  return `${lista} aula${faixas.length > 1 ? "s" : ""} da ${turno.toLowerCase()}`
}

/**
 * A data em que uma tela abre: hoje, se cai no semestre de trabalho; senão, o dia letivo mais perto dele,
 * com o aviso. Os semestres são criados um por vez, e entre o fim de um e o início do próximo, hoje fica
 * fora: abrir em hoje mostraria uma tela vazia sem dizer por quê.
 */
export function dataDeAbertura(
  hoje: string,
  semestre: { codigo: string; inicio: string; fim: string; situacao: "de_trabalho" | "em_preparacao" | "encerrado" },
): { data: string; aviso: string | null } {
  const deTrabalho = semestre.situacao === "de_trabalho";
  const nome = deTrabalho ? `O semestre de trabalho ${semestre.codigo}` : `O semestre ${semestre.codigo}`;
  if (hoje > semestre.fim) {
    return {
      data: diaLetivo(semestre.fim) ? semestre.fim : proximoDiaLetivo(semestre.fim, -1),
      aviso: `${nome} terminou em ${rotuloData(semestre.fim)}: a tela mostra o último dia dele.${deTrabalho ? " Para seguir, torne o próximo semestre o de trabalho em Semestres." : ""}`,
    }
  }
  if (hoje < semestre.inicio) {
    return {
      data: diaLetivo(semestre.inicio) ? semestre.inicio : proximoDiaLetivo(semestre.inicio, 1),
      aviso: `${nome} começa em ${rotuloData(semestre.inicio)}: a tela mostra o primeiro dia dele.`,
    }
  }
  return { data: hoje, aviso: null }
}
