/**
 * Sala da aula: conflito no período e propagação da sala de referência
 * (RN19, RN20, RN21, RN24, RN31, RN32).
 *
 * A alocação é por aula e tem vigência (RN23). Toda gravação de uso de sala
 * trava a sala antes de conferir o conflito, na mesma transação (D6).
 */
import { type Executor, type Transacao, travarSalas, type UsoDaSala, usosDaSala, schema } from "@aloca/database"
import type { alocacao as c } from "@aloca/contracts"
import { and, asc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm"

import { vespera } from "./periods"

/** Dia da semana de uma data `aaaa-mm-dd`: 1 é segunda, 7 é domingo. */
function diaDaSemana(data: string) {
  const dia = new Date(`${data}T00:00:00Z`).getUTCDay()
  return dia === 0 ? 7 : dia
}

/**
 * Usos da sala que impedem a aula semanal no período: nas datas do dia da
 * semana e nas faixas pedidas, menos os da própria aula (RN31).
 */
export async function conflitosNoPeriodo(
  tx: Transacao,
  pedido: { salaId: number; diaSemana: number; faixaIds: readonly number[]; de: string; ate: string; aulaId?: number },
): Promise<UsoDaSala[]> {
  if (pedido.ate < pedido.de) return []
  const faixas = new Set(pedido.faixaIds)
  const usos = await usosDaSala(tx, pedido.salaId, pedido.de, pedido.ate)
  return usos.filter(
    (u) =>
      faixas.has(u.faixaHorarioId) &&
      diaDaSemana(u.data) === pedido.diaSemana &&
      !(u.tipo === "aula" && u.referenciaId === pedido.aulaId),
  )
}

/** A aula não usa a sala de referência: laboratório ou disciplina fora da sala (RN32). */
export async function motivoForaDaSala(db: Executor, aulaId: number): Promise<"laboratorio" | "disciplina_fora_da_sala" | null> {
  const [linha] = await db.select().from(schema.vwAulaForaDaSala).where(eq(schema.vwAulaForaDaSala.aulaId, aulaId))
  return linha?.motivo ?? null
}

/** Um trecho de uma vigência: `ate` nulo vai até o fim do semestre. */
export interface TrechoDaSala {
  salaId: number
  de: string
  ate: string | null
}

/**
 * A sala de referência da turma em cada trecho do período (RN23). Antes de uma
 * troca vale a sala antiga; a turma sem vigência no começo do período fica sem
 * sala nesse começo.
 */
export async function salasDeReferenciaNoPeriodo(db: Executor, turmaId: number, periodo: { de: string; ate: string }): Promise<TrechoDaSala[]> {
  const { turmaSalaReferencia: v } = schema
  const linhas = await db
    .select({ salaId: v.salaId, de: v.vigenteDesde, ate: v.vigenteAte })
    .from(v)
    .where(and(eq(v.turmaId, turmaId), lte(v.vigenteDesde, periodo.ate), or(isNull(v.vigenteAte), gte(v.vigenteAte, periodo.de))))
    .orderBy(asc(v.vigenteDesde))
  return linhas.map((l) => ({ salaId: l.salaId, de: l.de > periodo.de ? l.de : periodo.de, ate: l.ate }))
}

export interface AulaParaAlocar {
  id: number
  diaSemana: number
  faixaIds: number[]
  laboratorioNoHorario: string | null
  turma: { id: number; turnoId: number }
}

/** Para onde a aula vai, sem gravar nada: a gravação e a prévia usam a mesma decisão. */
export type DestinoDaAula =
  | { tipo: "fora_da_sala" }
  | { tipo: "laboratorio"; salaId: number | null }
  | { tipo: "contraturno" }
  | { tipo: "sala_referencia"; trechos: TrechoDaSala[] }

/**
 * A sala que a aula deve ter no período, como a gravação manual do protótipo
 * (RN19, RN21, RN24, RN32):
 *
 * - laboratório do horário associado a uma sala: o laboratório (RN21);
 * - disciplina fora da sala: nenhuma sala, e não é pendência (RN32);
 * - aula no outro turno: fica sem sala, como contraturno;
 * - senão, a sala de referência da turma em cada trecho do período (RN23).
 */
export async function destinoDaAula(db: Executor, aula: AulaParaAlocar, periodo: { de: string; ate: string }): Promise<DestinoDaAula> {
  if (aula.laboratorioNoHorario) {
    const [laboratorio] = await db
      .select({ id: schema.sala.id })
      .from(schema.sala)
      .where(and(eq(schema.sala.situacao, "ativa"), sql`lower(${schema.sala.nomeNoHorario}) = lower(${aula.laboratorioNoHorario})`))
    return { tipo: "laboratorio", salaId: laboratorio?.id ?? null }
  }
  if (await motivoForaDaSala(db, aula.id)) return { tipo: "fora_da_sala" }

  const turnos = await db
    .selectDistinct({ turnoId: schema.faixaHorario.turnoId })
    .from(schema.faixaHorario)
    .where(inArray(schema.faixaHorario.id, aula.faixaIds))
  if (turnos.some((t) => t.turnoId !== aula.turma.turnoId)) return { tipo: "contraturno" }
  return { tipo: "sala_referencia", trechos: await salasDeReferenciaNoPeriodo(db, aula.turma.id, periodo) }
}

/**
 * O trecho do período em que a aula ainda não tem sala: até a véspera da
 * próxima alocação dela, para a sala nova não se sobrepor a um ajuste ou
 * encaixe que começa depois. Nulo quando a aula já tem sala no começo.
 */
async function periodoSemSala(tx: Transacao, aulaId: number, periodo: { de: string; ate: string }) {
  const { alocacao } = schema
  const linhas = await tx
    .select({ de: alocacao.vigenteDesde })
    .from(alocacao)
    .where(and(eq(alocacao.aulaId, aulaId), lte(alocacao.vigenteDesde, periodo.ate), or(isNull(alocacao.vigenteAte), gte(alocacao.vigenteAte, periodo.de))))
  if (linhas.some((l) => l.de <= periodo.de)) return null
  const proxima = linhas.map((l) => l.de).sort()[0]
  return proxima ? { de: periodo.de, ate: vespera(proxima), fim: vespera(proxima) as string | null } : { ...periodo, fim: null }
}

/** Grava a sala da aula no período, se ela estiver livre. `fim` nulo deixa a alocação aberta. Devolve se gravou. */
async function alocarSeLivre(
  tx: Transacao,
  aula: AulaParaAlocar,
  sala: { salaId: number; origem: c.OrigemDaSala },
  periodo: { de: string; ate: string },
  usuarioId: number,
  fim: string | null,
) {
  await travarSalas(tx, [sala.salaId])
  const conflitos = await conflitosNoPeriodo(tx, {
    salaId: sala.salaId,
    diaSemana: aula.diaSemana,
    faixaIds: aula.faixaIds,
    de: periodo.de,
    ate: periodo.ate,
    aulaId: aula.id,
  })
  if (conflitos.length) return false
  await tx.insert(schema.alocacao).values({
    aulaId: aula.id,
    salaId: sala.salaId,
    origem: sala.origem,
    vigenteDesde: periodo.de,
    vigenteAte: fim,
    confirmadaPor: usuarioId,
  })
  return true
}

/**
 * Dá à aula a sala que ela deve ter no período (`destinoDaAula`). A sala
 * ajustada antes (`preferida`, RN20) fica, se estiver livre. Na sala de
 * referência, cada trecho recebe a sala que valia nele; a aula fica sem sala
 * onde a sala estiver ocupada (RN24) ou onde a turma não tinha sala.
 */
export async function darSalaAAula(
  tx: Transacao,
  aula: AulaParaAlocar,
  periodo: { de: string; ate: string },
  usuarioId: number,
  preferida?: { salaId: number; origem: c.OrigemDaSala },
): Promise<c.MotivoSemSala | null> {
  const livre = await periodoSemSala(tx, aula.id, periodo)
  if (!livre) return null
  if (preferida) return (await alocarSeLivre(tx, aula, preferida, livre, usuarioId, livre.fim)) ? null : "sala_ocupada"

  const destino = await destinoDaAula(tx, aula, livre)
  switch (destino.tipo) {
    case "fora_da_sala":
      return null
    case "contraturno":
      return "contraturno"
    case "laboratorio":
      if (destino.salaId === null) return null
      return (await alocarSeLivre(tx, aula, { salaId: destino.salaId, origem: "horario_oficial" }, livre, usuarioId, livre.fim))
        ? null
        : "sala_ocupada"
    case "sala_referencia": {
      if (destino.trechos.length === 0) return "turma_sem_sala"
      let ocupada = false
      for (const trecho of destino.trechos) {
        // O trecho que acaba antes do período livre tem fim próprio; o último segue o período.
        const acabaAntes = trecho.ate !== null && trecho.ate < livre.ate
        const ate = acabaAntes ? trecho.ate! : livre.ate
        const gravou = await alocarSeLivre(
          tx,
          aula,
          { salaId: trecho.salaId, origem: "sala_referencia" },
          { de: trecho.de, ate },
          usuarioId,
          acabaAntes ? trecho.ate : livre.fim,
        )
        if (!gravou) ocupada = true
      }
      if (ocupada) return "sala_ocupada"
      return destino.trechos[0].de > livre.de ? "turma_sem_sala" : null
    }
  }
}
