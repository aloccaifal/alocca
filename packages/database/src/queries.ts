/**
 * Consultas dos valores calculados (modelo lógico, B4): as visões e a função
 * `uso_da_sala`. Servem a qualquer `Executor`, banco ou transação.
 */
import { inArray, sql } from "drizzle-orm"

import { vwAulaForaDaSala, vwCapacidadeSala, vwDefeitoSala, vwQuantidadeAula, vwQuantidadeTurma } from "./schema"
import { conferirData, type Data, type Executor } from "./types"

/** Os seis tipos de uso que `uso_da_sala` devolve. */
export const TIPOS_DE_USO = ["aula", "troca_na_data", "remanejamento", "uso_fixo", "indisponivel", "reserva"] as const
export type TipoDeUso = (typeof TIPOS_DE_USO)[number]

/** Um uso da sala numa data e numa faixa de horário (glossário: Uso). */
export interface UsoDaSala {
  data: Data
  faixaHorarioId: number
  tipo: TipoDeUso
  /**
   * O registro que gerou o uso: a aula, a eventualidade (troca de sala numa
   * data ou remanejamento de aula), o uso fixo não letivo, a indisponibilidade
   * ou a reserva.
   */
  referenciaId: number
}

interface LinhaDeUso {
  data: string
  faixa_horario_id: number
  tipo: TipoDeUso
  referencia_id: number
}

/**
 * Usos de uma sala entre duas datas, uma linha por data, faixa e uso (RN31,
 * RN52). É a base da agenda acadêmica, das faixas livres e da conferência de
 * conflito. Já desconta dias sem aula, turma fora da sala e eventualidades.
 */
export async function usosDaSala(db: Executor, salaId: number, de: Data, ate: Data): Promise<UsoDaSala[]> {
  conferirData(de, "de")
  conferirData(ate, "ate")
  // data::text: os drivers convertem `date` de jeitos diferentes; em texto, sai igual nos dois.
  // O resultado bruto muda com o driver, mas os dois trazem as linhas em `rows`.
  const resultado: { rows: LinhaDeUso[] } = await db.execute(sql`
    select data::text as data, faixa_horario_id, tipo, referencia_id
      from uso_da_sala(${salaId}::integer, ${de}::date, ${ate}::date)
     order by data, faixa_horario_id, tipo, referencia_id`)
  return resultado.rows.map((linha) => ({
    data: linha.data,
    faixaHorarioId: linha.faixa_horario_id,
    tipo: linha.tipo,
    referenciaId: linha.referencia_id,
  }))
}

/**
 * Usos de várias salas entre duas datas, numa consulta só, por sala (RNF017).
 * Dá o mesmo resultado de `usosDaSala` para cada sala, sem uma ida ao banco por
 * sala: a busca de salas livres e as sugestões avaliam todas as salas do campus.
 * Toda sala pedida volta no mapa, com lista vazia quando não tem uso.
 */
export async function usosDasSalas(db: Executor, salaIds: readonly number[], de: Data, ate: Data): Promise<Map<number, UsoDaSala[]>> {
  conferirData(de, "de")
  conferirData(ate, "ate")
  const porSala = new Map<number, UsoDaSala[]>(salaIds.map((id) => [id, []]))
  if (salaIds.length === 0) return porSala
  const ids = sql.join(
    [...new Set(salaIds)].map((id) => sql`${id}::integer`),
    sql`, `,
  )
  const resultado: { rows: (LinhaDeUso & { sala_id: number })[] } = await db.execute(sql`
    select s.id as sala_id, u.data::text as data, u.faixa_horario_id, u.tipo, u.referencia_id
      from unnest(array[${ids}]) as s(id)
     cross join lateral uso_da_sala(s.id, ${de}::date, ${ate}::date) as u
     order by s.id, u.data, u.faixa_horario_id, u.tipo, u.referencia_id`)
  for (const linha of resultado.rows) {
    porSala.get(Number(linha.sala_id))!.push({
      data: linha.data,
      faixaHorarioId: linha.faixa_horario_id,
      tipo: linha.tipo,
      referenciaId: linha.referencia_id,
    })
  }
  return porSala
}

/**
 * Capacidade das salas: cadeiras em condições de uso da vistoria concluída mais
 * recente (RN09). `null` quando a sala não tem vistoria concluída, porque a
 * capacidade é desconhecida, não zero (RN10). Sem `salaIds`, devolve todas.
 */
export function capacidadeDasSalas(db: Executor, salaIds?: readonly number[]) {
  const consulta = db.select().from(vwCapacidadeSala)
  return salaIds ? consulta.where(inArray(vwCapacidadeSala.salaId, [...salaIds])) : consulta
}

/** Defeitos das salas: itens com problema na vistoria que deu a capacidade (RN13). */
export function defeitosDasSalas(db: Executor, salaIds?: readonly number[]) {
  const consulta = db.select().from(vwDefeitoSala)
  return salaIds ? consulta.where(inArray(vwDefeitoSala.salaId, [...salaIds])) : consulta
}

/** Quantidade de alunos considerada de cada aula (RN15). `null` quando desconhecida (RN17). */
export function quantidadeConsideradaDasAulas(db: Executor, aulaIds?: readonly number[]) {
  const consulta = db.select().from(vwQuantidadeAula)
  return aulaIds ? consulta.where(inArray(vwQuantidadeAula.aulaId, [...aulaIds])) : consulta
}

/** Quantidade de alunos considerada de cada turma (RN16). `null` quando desconhecida (RN17). */
export function quantidadeConsideradaDasTurmas(db: Executor, turmaIds?: readonly number[]) {
  const consulta = db.select().from(vwQuantidadeTurma)
  return turmaIds ? consulta.where(inArray(vwQuantidadeTurma.turmaId, [...turmaIds])) : consulta
}

/** Aulas que não usam a sala de referência: disciplina fora da sala ou laboratório (RN32). */
export function aulasForaDaSala(db: Executor, aulaIds?: readonly number[]) {
  const consulta = db.select().from(vwAulaForaDaSala)
  return aulaIds ? consulta.where(inArray(vwAulaForaDaSala.aulaId, [...aulaIds])) : consulta
}
