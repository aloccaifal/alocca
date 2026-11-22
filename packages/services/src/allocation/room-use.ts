/**
 * Sala da aula: conflito no período e propagação da sala de referência
 * (RN19, RN20, RN21, RN24, RN31, RN32).
 *
 * A alocação é por aula e tem vigência (RN23). Toda gravação de uso de sala
 * trava a sala antes de conferir o conflito, na mesma transação (D6).
 */
import { type Transacao, travarSalas, type UsoDaSala, usosDaSala, schema } from "@aloca/database"
import type { alocacao as c } from "@aloca/contracts"
import { and, eq, inArray, sql } from "drizzle-orm"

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
export async function motivoForaDaSala(tx: Transacao, aulaId: number): Promise<"laboratorio" | "disciplina_fora_da_sala" | null> {
  const [linha] = await tx.select().from(schema.vwAulaForaDaSala).where(eq(schema.vwAulaForaDaSala.aulaId, aulaId))
  return linha?.motivo ?? null
}

interface AulaParaAlocar {
  id: number
  diaSemana: number
  faixaIds: number[]
  laboratorioNoHorario: string | null
  turma: { salaReferenciaId: number | null; turnoId: number }
}

/** Grava a sala da aula no período, se ela estiver livre. Devolve se gravou. */
async function alocarSeLivre(
  tx: Transacao,
  aula: AulaParaAlocar,
  sala: { salaId: number; origem: c.OrigemDaSala },
  periodo: { de: string; ate: string },
  usuarioId: number,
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
    confirmadaPor: usuarioId,
  })
  return true
}

/**
 * Dá à aula a sala que ela deve ter no período, como a gravação manual do
 * protótipo (RN19, RN21, RN24):
 *
 * - `preferida` (a sala ajustada antes, RN20): fica, se estiver livre;
 * - laboratório do horário associado a uma sala: o laboratório (RN21);
 * - disciplina fora da sala: nenhuma sala, e não é pendência (RN32);
 * - aula no outro turno: fica sem sala, como contraturno;
 * - senão, a sala de referência da turma, se estiver livre (RN24).
 */
export async function darSalaAAula(
  tx: Transacao,
  aula: AulaParaAlocar,
  periodo: { de: string; ate: string },
  usuarioId: number,
  preferida?: { salaId: number; origem: c.OrigemDaSala },
): Promise<c.MotivoSemSala | null> {
  if (preferida) return (await alocarSeLivre(tx, aula, preferida, periodo, usuarioId)) ? null : "sala_ocupada"

  if (aula.laboratorioNoHorario) {
    const [laboratorio] = await tx
      .select({ id: schema.sala.id })
      .from(schema.sala)
      .where(and(eq(schema.sala.situacao, "ativa"), sql`lower(${schema.sala.nomeNoHorario}) = lower(${aula.laboratorioNoHorario})`))
    if (!laboratorio) return null
    return (await alocarSeLivre(tx, aula, { salaId: laboratorio.id, origem: "horario_oficial" }, periodo, usuarioId))
      ? null
      : "sala_ocupada"
  }
  if (await motivoForaDaSala(tx, aula.id)) return null

  const turnos = await tx
    .selectDistinct({ turnoId: schema.faixaHorario.turnoId })
    .from(schema.faixaHorario)
    .where(inArray(schema.faixaHorario.id, aula.faixaIds))
  if (turnos.some((t) => t.turnoId !== aula.turma.turnoId)) return "contraturno"
  if (!aula.turma.salaReferenciaId) return "turma_sem_sala"
  return (await alocarSeLivre(tx, aula, { salaId: aula.turma.salaReferenciaId, origem: "sala_referencia" }, periodo, usuarioId))
    ? null
    : "sala_ocupada"
}
