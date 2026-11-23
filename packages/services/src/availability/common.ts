/**
 * Peças comuns de Disponibilidade e reservas: datas, faixas de horário, dias
 * sem aula e salas.
 */
import { type Executor, schema } from "@aloca/database"
import type { disponibilidade as c } from "@aloca/contracts"
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm"

import { hoje, somarDias } from "../common"
import { RegraRecusada } from "../errors"
import { diaDaSemana } from "../allocation/candidates"
import type { Semestre } from "../allocation/periods"
import { lerSalas } from "../registry/rooms-read"

export { diaDaSemana }

/** "2026-04-15" para "15/04/2026". */
export const emBr = (data: string) => data.split("-").reverse().join("/")

/** "2026-04-15" para "15/04". */
export const diaEMes = (data: string) => emBr(data).slice(0, 5)

/** "a", "a e b", "a, b e c". */
export function listaPorExtenso(itens: string[]) {
  return itens.length > 1 ? `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}` : (itens[0] ?? "")
}

/** "2ª aula da manhã", "1ª e 2ª aulas da manhã", "6ª aula da manhã e 1ª aula da tarde". */
export function faixasPorExtenso(faixas: c.FaixaResumida[]) {
  const porTurno = new Map<string, number[]>()
  for (const f of faixas) porTurno.set(f.turno, [...(porTurno.get(f.turno) ?? []), f.ordem])
  return listaPorExtenso(
    [...porTurno].map(([turno, ordens]) => {
      const lista = listaPorExtenso([...ordens].sort((a, b) => a - b).map((o) => `${o}ª`))
      return `${lista} ${ordens.length > 1 ? "aulas" : "aula"} da ${turno.toLowerCase()}`
    }),
  )
}

/** Hoje, dentro das datas do semestre: o dia em que se olha a grade. */
export function diaDoSemestre(semestre: { inicio: string; fim: string }) {
  const dia = hoje()
  return dia < semestre.inicio ? semestre.inicio : dia > semestre.fim ? semestre.fim : dia
}

/** A data `naData` pedida, ou hoje dentro do semestre; recusa a que fica fora dele. */
export function dataNoSemestre(semestre: Semestre, naData?: string) {
  if (!naData) return diaDoSemestre(semestre)
  if (naData < semestre.inicio || naData > semestre.fim) {
    throw new RegraRecusada(`A data ${emBr(naData)} fica fora do semestre ${semestre.codigo} (${emBr(semestre.inicio)} a ${emBr(semestre.fim)}).`)
  }
  return naData
}

/** O semestre que contém a data. Os semestres não se sobrepõem. */
export async function semestreDaData(db: Executor, data: string): Promise<Semestre | null> {
  const [semestre] = await db
    .select()
    .from(schema.semestre)
    .where(and(lte(schema.semestre.inicio, data), gte(schema.semestre.fim, data)))
  return semestre ?? null
}

/** Recusa as datas que já passaram: as datas passadas são só para consulta (RN56). */
export function exigirQueNaoPassou(datas: string[], oQue = "A data") {
  const passadas = datas.filter((d) => d < hoje())
  if (passadas.length === 0) return
  const quais = listaPorExtenso(passadas.map(emBr))
  throw new RegraRecusada(
    `${passadas.length === 1 ? `${oQue} ${quais} já passou` : `As datas ${quais} já passaram`}: datas passadas são só para consulta (RN56).`,
    { regra: "RN56" },
  )
}

/** As datas do período, só as do dia da semana pedido, ou todas menos os domingos. */
export function datasDoPeriodo(de: string, ate: string, diaSemana?: number) {
  const datas: string[] = []
  for (let d = de; d <= ate; d = somarDias(d, 1)) {
    const dia = diaDaSemana(d)
    if (diaSemana ? dia === diaSemana : dia !== 7) datas.push(d)
  }
  return datas
}

export type FaixaDoSemestre = c.FaixaResumida & { semestreId: number; turnoOrdem: number }

/** Faixas de horário, em ordem de turno e de faixa. */
export async function lerFaixas(
  db: Executor,
  filtros: { ids?: readonly number[]; semestreId?: number; turnoId?: number },
): Promise<FaixaDoSemestre[]> {
  if (filtros.ids && filtros.ids.length === 0) return []
  const { faixaHorario: f, turno } = schema
  const linhas = await db
    .select({
      id: f.id,
      ordem: f.ordem,
      turnoId: f.turnoId,
      turno: turno.nome,
      turnoOrdem: turno.ordem,
      inicio: f.inicio,
      fim: f.fim,
      semestreId: f.semestreId,
    })
    .from(f)
    .innerJoin(turno, eq(turno.id, f.turnoId))
    .where(
      and(
        filtros.ids ? inArray(f.id, [...filtros.ids]) : undefined,
        filtros.semestreId ? eq(f.semestreId, filtros.semestreId) : undefined,
        filtros.turnoId ? eq(f.turnoId, filtros.turnoId) : undefined,
      ),
    )
    .orderBy(asc(turno.ordem), asc(f.ordem))
  return linhas.map((l) => ({ ...l, inicio: l.inicio.slice(0, 5), fim: l.fim.slice(0, 5) }))
}

/** A faixa sem os campos internos, como o contrato a mostra. */
export function faixaResumida(f: c.FaixaResumida): c.FaixaResumida {
  return { id: f.id, ordem: f.ordem, turnoId: f.turnoId, turno: f.turno, inicio: f.inicio, fim: f.fim }
}

/** Agrupa as faixas por turno, na ordem em que vieram. */
export function turnosDasFaixas(faixas: c.FaixaResumida[]): c.TurnoComAsFaixas[] {
  const turnos: c.TurnoComAsFaixas[] = []
  for (const f of faixas) {
    let turno = turnos.find((t) => t.id === f.turnoId)
    if (!turno) turnos.push((turno = { id: f.turnoId, nome: f.turno, faixas: [] }))
    turno.faixas.push(faixaResumida(f))
  }
  return turnos
}

/** Os dias sem aula entre duas datas, de todos os semestres: data e motivo (RN36). */
export async function diasSemAulaEntre(db: Executor, de: string, ate: string): Promise<Map<string, string>> {
  const linhas = await db
    .select({ data: schema.diaSemAula.data, motivo: schema.diaSemAula.motivo })
    .from(schema.diaSemAula)
    .where(and(gte(schema.diaSemAula.data, de), lte(schema.diaSemAula.data, ate)))
    .orderBy(asc(schema.diaSemAula.data))
  return new Map(linhas.map((l) => [l.data, l.motivo]))
}

export type SalaComSituacao = c.SalaDaAgenda & { andar: number; desativada: boolean }

/** Salas com bloco, capacidade e defeitos, em ordem de código. */
export async function salasDaAgenda(
  db: Executor,
  filtros: { ids?: readonly number[]; blocoId?: number; tipo?: c.SalaDaAgenda["tipo"] } = {},
): Promise<SalaComSituacao[]> {
  if (filtros.ids && filtros.ids.length === 0) return []
  const salas = await lerSalas(db, filtros)
  return salas.map((s) => ({
    id: s.id,
    codigo: s.codigo,
    bloco: { id: s.bloco.id, sigla: s.bloco.sigla },
    tipo: s.tipo,
    capacidade: s.capacidade,
    defeitos: s.defeitos,
    andar: s.andar,
    desativada: s.situacao === "desativada",
  }))
}

/** A sala sem os campos internos, como o contrato a mostra. */
export function salaDaAgenda(s: c.SalaDaAgenda): c.SalaDaAgenda {
  return { id: s.id, codigo: s.codigo, bloco: s.bloco, tipo: s.tipo, capacidade: s.capacidade, defeitos: s.defeitos }
}

/** As que comportam os participantes primeiro; depois, da menor para a maior capacidade, como no protótipo. */
export function porCapacidade<T extends { codigo: string; capacidade: number | null }>(participantes: number | null | undefined) {
  const cabe = (s: T) => (participantes && s.capacidade !== null ? s.capacidade >= participantes : false)
  return (a: T, b: T) =>
    Number(cabe(b)) - Number(cabe(a)) || (a.capacidade ?? 99) - (b.capacidade ?? 99) || a.codigo.localeCompare(b.codigo)
}
