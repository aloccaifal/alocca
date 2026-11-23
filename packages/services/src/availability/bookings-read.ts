/**
 * Leitura das reservas (UC34, UC39; RF074, RF077, RF079, RF080), comum à lista,
 * ao detalhe, às gravações e à agenda.
 */
import { type Executor, schema } from "@aloca/database"
import type { disponibilidade as c } from "@aloca/contracts"
import { and, asc, count, eq, gte, inArray, lte, type SQL, sql } from "drizzle-orm"

import { emIso, hoje } from "../common"
import { diaEMes, faixaResumida, lerFaixas, listaPorExtenso } from "./common"

const DIA_DA_SERIE: Readonly<Record<number, string>> = {
  1: "Toda segunda",
  2: "Toda terça",
  3: "Toda quarta",
  4: "Toda quinta",
  5: "Toda sexta",
  6: "Todo sábado",
}

/** "Toda quarta de 22/04 a 13/05" ou "Datas avulsas: 10/03, 24/03 e 02/04". */
function rotuloDaSerie(serie: { tipo: c.TipoDeSerie; diaSemana: number | null; de: string | null; ate: string | null }, datas: string[]) {
  if (serie.tipo === "toda_semana") return `${DIA_DA_SERIE[serie.diaSemana!]} de ${diaEMes(serie.de!)} a ${diaEMes(serie.ate!)}`
  return `Datas avulsas: ${listaPorExtenso([...new Set(datas)].sort((a, b) => a.localeCompare(b)).map(diaEMes))}`
}

/** As reservas pedidas, em ordem de data e sala. */
export async function lerReservas(db: Executor, ids: readonly number[]): Promise<c.ReservaDaLista[]> {
  if (ids.length === 0) return []
  const { reserva: r, sala, reservaRecorrente: rr, usuario, reservaFaixa: rf } = schema
  const linhas = await db
    .select({ reserva: r, sala: { id: sala.id, codigo: sala.codigo }, serie: rr, canceladaPor: usuario.nome })
    .from(r)
    .innerJoin(sala, eq(sala.id, r.salaId))
    .leftJoin(rr, eq(rr.id, r.reservaRecorrenteId))
    .leftJoin(usuario, eq(usuario.id, r.canceladaPor))
    .where(inArray(r.id, [...ids]))
    .orderBy(asc(r.data), asc(sala.codigo), asc(r.id))
  const serieIds = [...new Set(linhas.flatMap((l) => (l.serie ? [l.serie.id] : [])))]
  const [faixasDasReservas, datasDasSeries] = await Promise.all([
    db.select().from(rf).where(inArray(rf.reservaId, [...ids])),
    serieIds.length
      ? db.select({ serieId: r.reservaRecorrenteId, data: r.data }).from(r).where(inArray(r.reservaRecorrenteId, serieIds))
      : Promise.resolve([]),
  ])
  const faixas = await lerFaixas(db, { ids: [...new Set(faixasDasReservas.map((f) => f.faixaHorarioId))] })
  const dia = hoje()

  return linhas.map(({ reserva, sala: s, serie, canceladaPor }) => ({
    id: reserva.id,
    data: reserva.data,
    sala: s,
    faixas: faixas.filter((f) => faixasDasReservas.some((x) => x.reservaId === reserva.id && x.faixaHorarioId === f.id)).map(faixaResumida),
    responsavel: { nome: reserva.responsavelNome, vinculo: reserva.responsavelVinculo, contato: reserva.responsavelContato },
    finalidade: reserva.finalidade,
    participantesPrevistos: reserva.participantesPrevistos,
    acimaDaCapacidadeConfirmada: reserva.acimaCapacidadeConfirmada,
    situacao: reserva.situacao,
    cancelamento:
      reserva.situacao === "cancelada"
        ? { motivo: reserva.motivoCancelamento!, em: emIso(reserva.canceladaEm)!, por: canceladaPor ?? "" }
        : null,
    serie: serie && {
      id: serie.id,
      tipo: serie.tipo,
      rotulo: rotuloDaSerie(serie, datasDasSeries.filter((d) => d.serieId === serie.id).map((d) => d.data)),
    },
    autorizacaoAnexada: reserva.autorizacaoArquivo !== null,
    podeMudar: reserva.situacao === "ativa" && reserva.data >= dia,
  }))
}

/** Uma reserva, como está no banco; `null` quando não existe. */
export async function linhaDaReserva(db: Executor, id: number) {
  const [linha] = await db.select().from(schema.reserva).where(eq(schema.reserva.id, id))
  return linha ?? null
}

export interface FiltrosDaBusca {
  situacao?: c.SituacaoDaReserva
  busca?: string
  de?: string
  ate?: string
  turnoId?: number
  finalidade?: c.Finalidade
  salaId?: number
  semestreId?: number
}

/** As condições dos filtros, menos a situação, que dá a contagem de cada uma. */
function condicoes(f: FiltrosDaBusca): (SQL | undefined)[] {
  const { reserva: r, sala } = schema
  return [
    f.semestreId ? eq(r.semestreId, f.semestreId) : undefined,
    f.salaId ? eq(r.salaId, f.salaId) : undefined,
    f.finalidade ? eq(r.finalidade, f.finalidade) : undefined,
    f.de ? gte(r.data, f.de) : undefined,
    f.ate ? lte(r.data, f.ate) : undefined,
    f.turnoId
      ? sql`exists (select 1 from reserva_faixa rf join faixa_horario fh on fh.id = rf.faixa_horario_id
                     where rf.reserva_id = ${r.id} and fh.turno_id = ${f.turnoId})`
      : undefined,
    f.busca
      ? sql`(chave_texto(${sala.codigo}) like '%' || chave_texto(${f.busca}) || '%'
             or chave_texto(${r.responsavelNome}) like '%' || chave_texto(${f.busca}) || '%')`
      : undefined,
  ]
}

/** Uma página das reservas, em ordem de data e sala, com o total e as contagens por situação. */
export async function buscarReservas(db: Executor, f: FiltrosDaBusca, pagina: { pagina: number; porPagina: number }) {
  const { reserva: r, sala } = schema
  const base = condicoes(f)
  const contagens = await db
    .select({ situacao: r.situacao, total: count() })
    .from(r)
    .innerJoin(sala, eq(sala.id, r.salaId))
    .where(and(...base))
    .groupBy(r.situacao)
  const porSituacao: Record<c.SituacaoDaReserva, number> = { ativa: 0, cancelada: 0 }
  for (const linha of contagens) porSituacao[linha.situacao] = linha.total
  const onde = and(...base, f.situacao ? eq(r.situacao, f.situacao) : undefined)
  const ids = await db
    .select({ id: r.id })
    .from(r)
    .innerJoin(sala, eq(sala.id, r.salaId))
    .where(onde)
    .orderBy(asc(r.data), asc(sala.codigo), asc(r.id))
    .limit(pagina.porPagina)
    .offset((pagina.pagina - 1) * pagina.porPagina)
  return {
    ids: ids.map((x) => x.id),
    total: f.situacao ? porSituacao[f.situacao] : porSituacao.ativa + porSituacao.cancelada,
    porSituacao,
  }
}
