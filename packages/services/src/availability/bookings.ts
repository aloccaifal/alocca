/**
 * Reservas (UC34, UC39; RF074 a RF080; RN11, RN12, RN31, RN35, RN39, RN41,
 * RN56, RN58; RNF007, RNF012).
 *
 * A reserva ocupa a sala numa data, em uma ou mais faixas de qualquer turno
 * (decisão 16), sem mudar as outras datas (RN35). A série é uma reserva por
 * data, ligada à reserva recorrente (RF077, RF079). A prévia mostra as datas
 * com uso; a gravação trava as salas, confere tudo de novo e grava a série
 * inteira ou nada. O dia sem aula é data livre para a reserva (RN58).
 */
import { comAutor, type Executor, schema, travarSalas, type UsoDaSala, usosDaSala } from "@aloca/database"
import { disponibilidade as c, type Lista, type z } from "@aloca/contracts"
import { and, asc, eq, gte, inArray } from "drizzle-orm"

import { hoje, somarDias } from "../common"
import { Conflito, NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta } from "../operation"
import { exigirSemestreAberto, lerSemestre, type Semestre } from "../allocation/periods"
import { buscarReservas, linhaDaReserva, lerReservas } from "./bookings-read"
import {
  diaDaSemana,
  diaEMes,
  diasSemAulaEntre,
  emBr,
  exigirQueNaoPassou,
  type FaixaDoSemestre,
  faixaResumida,
  lerFaixas,
  listaPorExtenso,
  porCapacidade,
  salaDaAgenda,
  type SalaComSituacao,
  salasDaAgenda,
} from "./common"
import { descreverUsos } from "./uses"

type Quando = z.output<typeof c.quandoDaReserva>
type LinhaDaReserva = typeof schema.reserva.$inferSelect

/** As datas da reserva: a data, as datas avulsas ou as da semana entre as duas datas. */
function datasDe(quando: Quando): string[] {
  if (quando.repeticao === "uma_data") return [quando.data]
  if (quando.repeticao === "datas_avulsas") return quando.datas
  const datas: string[] = []
  for (let d = quando.de; d <= quando.ate; d = somarDias(d, 7)) datas.push(d)
  return datas
}

interface Preparado {
  sala: SalaComSituacao
  faixas: FaixaDoSemestre[]
  semestre: Semestre
}

/** Confere a sala, as faixas e as datas, na prévia e de novo na gravação. */
async function prepararPedido(db: Executor, salaId: number, faixaIds: readonly number[], datas: readonly string[]): Promise<Preparado> {
  const [sala] = await salasDaAgenda(db, { ids: [salaId] })
  if (!sala) throw new NaoEncontrado("Sala não encontrada. Atualize a tela e tente de novo.")
  if (sala.desativada) throw new RegraRecusada(`A ${sala.codigo} está desativada e não recebe reservas (RN11).`, { regra: "RN11" })
  const faixas = await lerFaixas(db, { ids: faixaIds })
  if (faixas.length !== faixaIds.length) throw new RegraRecusada("Uma das faixas de horário não existe mais. Atualize a tela e tente de novo.")
  if (new Set(faixas.map((f) => f.semestreId)).size > 1) throw new RegraRecusada("As faixas de horário são de semestres diferentes. Escolha as de um semestre só.")
  const semestre = await lerSemestre(db, faixas[0].semestreId)
  exigirSemestreAberto(semestre)
  exigirQueNaoPassou([...datas])
  const domingos = datas.filter((d) => diaDaSemana(d) === 7)
  if (domingos.length) {
    throw new RegraRecusada(`${listaPorExtenso(domingos.map(emBr))} ${domingos.length === 1 ? "é domingo" : "são domingos"}: escolha datas de segunda a sábado.`)
  }
  const fora = datas.filter((d) => d < semestre.inicio || d > semestre.fim)
  if (fora.length) {
    throw new RegraRecusada(
      `${listaPorExtenso(fora.map(emBr))} ${fora.length === 1 ? "fica" : "ficam"} fora do semestre ${semestre.codigo} (${emBr(semestre.inicio)} a ${emBr(semestre.fim)}), o das faixas de horário.`,
    )
  }
  return { sala, faixas, semestre }
}

/** Os usos que impedem a reserva na sala, por data, fora os das reservas que estão sendo alteradas (RN31). */
async function usosQueImpedem(db: Executor, salaId: number, datas: readonly string[], faixaIds: readonly number[], ignorar: readonly number[] = []) {
  const porData = new Map<string, UsoDaSala[]>(datas.map((d) => [d, []]))
  if (datas.length === 0) return porData
  const de = datas.reduce((m, d) => (d < m ? d : m), datas[0])
  const ate = datas.reduce((m, d) => (d > m ? d : m), datas[0])
  const faixas = new Set(faixaIds)
  for (const u of await usosDaSala(db, salaId, de, ate)) {
    if (!porData.has(u.data) || !faixas.has(u.faixaHorarioId)) continue
    if (u.tipo === "reserva" && ignorar.includes(u.referenciaId)) continue
    porData.get(u.data)!.push(u)
  }
  return porData
}

/** As salas ativas livres nas mesmas faixas, em cada data com uso, para usar só nela (RF078). */
async function outrasSalasLivres(db: Executor, datas: string[], faixaIds: readonly number[], exceto: number, participantes: number | null) {
  const resultado = new Map<string, SalaComSituacao[]>(datas.map((d) => [d, []]))
  if (datas.length === 0) return resultado
  const salas = (await salasDaAgenda(db)).filter((s) => !s.desativada && s.id !== exceto)
  const de = datas.reduce((m, d) => (d < m ? d : m), datas[0])
  const ate = datas.reduce((m, d) => (d > m ? d : m), datas[0])
  const faixas = new Set(faixaIds)
  for (const sala of salas) {
    const usos = await usosDaSala(db, sala.id, de, ate)
    for (const d of datas) if (!usos.some((u) => u.data === d && faixas.has(u.faixaHorarioId))) resultado.get(d)!.push(sala)
  }
  for (const lista of resultado.values()) lista.sort(porCapacidade(participantes))
  return resultado
}

function capacidadeDaReserva(participantes: number | null, capacidade: number | null): c.PreviaDaReserva["capacidade"] {
  const situacao = participantes === null || capacidade === null ? "desconhecida" : participantes > capacidade ? "acima" : "cabe"
  return { participantes, capacidade, situacao }
}

function mensagemDeCapacidade(participantes: number, capacidade: number, codigo: string) {
  return `São ${participantes} participantes para ${capacidade} cadeiras na ${codigo}. Confirme para reservar acima da capacidade (RN39).`
}

/** A prévia das datas na sala: livres, com uso (e as outras salas livres nelas) e avisos (RF078, RN39). */
async function montarPrevia(
  db: Executor,
  pedido: { salaId: number; faixaIds: readonly number[]; datas: string[]; participantes: number | null; ignorar?: readonly number[] },
): Promise<c.PreviaDaReserva> {
  const { sala, faixas } = await prepararPedido(db, pedido.salaId, pedido.faixaIds, pedido.datas)
  const porData = await usosQueImpedem(db, sala.id, pedido.datas, pedido.faixaIds, pedido.ignorar)
  const plano = [...porData].flatMap(([data, usos]) => usos.map((uso) => ({ data, uso })))
  const descritos = await descreverUsos(db, plano.map((p) => p.uso), new Map(faixas.map((f) => [f.id, faixaResumida(f)])))
  const comUso = pedido.datas.filter((d) => porData.get(d)!.length > 0)
  const alternativas = await outrasSalasLivres(db, comUso, pedido.faixaIds, sala.id, pedido.participantes)
  const semAula = await diasSemAulaEntre(db, pedido.datas[0], pedido.datas.at(-1)!)

  const capacidade = capacidadeDaReserva(pedido.participantes, sala.capacidade)
  const avisos: string[] = []
  if (capacidade.situacao === "acima") avisos.push(mensagemDeCapacidade(pedido.participantes!, sala.capacidade!, sala.codigo))
  if (sala.capacidade === null) avisos.push(`A ${sala.codigo} ainda não tem a capacidade da vistoria: confira se os participantes cabem nela.`)
  const diasSemAula = pedido.datas.filter((d) => semAula.has(d))
  if (diasSemAula.length) {
    avisos.push(
      `${listaPorExtenso(diasSemAula.map((d) => `${diaEMes(d)} (${semAula.get(d)})`))} ${diasSemAula.length === 1 ? "é dia" : "são dias"} sem aula: as aulas regulares não acontecem (RN58).`,
    )
  }
  return {
    sala: salaDaAgenda(sala),
    faixas: faixas.map(faixaResumida),
    datas: pedido.datas.map((data) => ({
      data,
      livre: porData.get(data)!.length === 0,
      conflitos: descritos.filter((_, i) => plano[i].data === data),
      diaSemAula: semAula.get(data) ?? null,
      outrasSalas: (alternativas.get(data) ?? []).map((s) => ({ id: s.id, codigo: s.codigo, capacidade: s.capacidade })),
    })),
    livres: pedido.datas.length - comUso.length,
    capacidade,
    precisaConfirmar: capacidade.situacao === "acima",
    avisos,
  }
}

/** "A BPRI-1-07 já tem uso em 15/04 e 22/04 nessas faixas de horário (RN31)." */
function mensagemDoConflito(conflitos: { codigo: string; data: string }[]) {
  const [primeiro] = conflitos
  const datas = [...new Set(conflitos.filter((x) => x.codigo === primeiro.codigo).map((x) => x.data))].sort((a, b) => a.localeCompare(b))
  return `A ${primeiro.codigo} já tem uso em ${listaPorExtenso(datas.map(diaEMes))} nessas faixas de horário (RN31). Abra a prévia de novo e escolha outra sala, data ou faixa.`
}

/**
 * Confere de novo as datas de cada sala: sala, faixas e datas, o conflito (RN31)
 * e a capacidade (RN39). Na gravação, roda com as salas travadas.
 */
async function conferirGravacao(
  db: Executor,
  porSala: Map<number, string[]>,
  pedido: { faixaIds: readonly number[]; participantes: number; confirmarCapacidade: boolean; ignorar?: readonly number[] },
) {
  const preparados = new Map<number, Preparado>()
  const conflitos: UsoDaSala[] = []
  const onde: { codigo: string; data: string }[] = []
  for (const [salaId, datas] of porSala) {
    const preparado = await prepararPedido(db, salaId, pedido.faixaIds, datas)
    preparados.set(salaId, preparado)
    for (const [data, usos] of await usosQueImpedem(db, salaId, datas, pedido.faixaIds, pedido.ignorar)) {
      conflitos.push(...usos)
      if (usos.length) onde.push({ codigo: preparado.sala.codigo, data })
    }
  }
  if (conflitos.length) throw new Conflito(mensagemDoConflito(onde), { regra: "RN31", conflitos })
  const acima = [...preparados.values()].find((p) => p.sala.capacidade !== null && pedido.participantes > p.sala.capacidade)
  if (acima && !pedido.confirmarCapacidade) {
    throw new RegraRecusada(mensagemDeCapacidade(pedido.participantes, acima.sala.capacidade!, acima.sala.codigo), { regra: "RN39" })
  }
  return preparados
}

/** A reserva ativa e de data que não passou é a única que muda (RN56). */
export function exigirQueSePossaMudar(reserva: LinhaDaReserva) {
  if (reserva.situacao === "cancelada") throw new RegraRecusada("A reserva já foi cancelada.", { regra: "RN41" })
  if (reserva.data < hoje()) throw new RegraRecusada(`A reserva de ${emBr(reserva.data)} já passou: datas passadas são só para consulta (RN56).`, { regra: "RN56" })
}

export async function lerLinhaDaReserva(db: Executor, id: number) {
  const linha = await linhaDaReserva(db, id)
  if (!linha) throw new NaoEncontrado("Reserva não encontrada. Atualize a tela e tente de novo.")
  return linha
}

function dadosDaGravacao(p: {
  responsavelNome: string
  responsavelVinculo: string
  responsavelContato: string | null
  finalidade: c.Finalidade
  participantesPrevistos: number
}) {
  return {
    responsavelNome: p.responsavelNome,
    responsavelVinculo: p.responsavelVinculo,
    responsavelContato: p.responsavelContato,
    finalidade: p.finalidade,
    participantesPrevistos: p.participantesPrevistos,
  }
}

// ---------------------------------------------------------------------------
// Operações
// ---------------------------------------------------------------------------

/** As reservas, com filtros, em ordem de data (RF080). */
export const listarReservas = consulta({
  area: "disponibilidade_e_reservas",
  entrada: c.listarReservas,
  async executar(ctx, { pagina, porPagina, ...filtros }): Promise<c.ListaDeReservas> {
    const { ids, total, porSituacao } = await buscarReservas(ctx.db, filtros, { pagina, porPagina })
    return { itens: await lerReservas(ctx.db, ids), total, pagina, porPagina, porSituacao }
  },
})

/** A reserva com a capacidade e os defeitos da sala e as outras datas da série (RN13). */
export const detalharReserva = consulta({
  area: "disponibilidade_e_reservas",
  entrada: c.daReserva,
  async executar(ctx, { id }): Promise<c.ReservaDetalhada> {
    const linha = await lerLinhaDaReserva(ctx.db, id)
    const [reserva] = await lerReservas(ctx.db, [id])
    const [sala] = await salasDaAgenda(ctx.db, { ids: [linha.salaId] })
    const irmas = linha.reservaRecorrenteId
      ? await ctx.db
          .select({ id: schema.reserva.id, data: schema.reserva.data, sala: schema.sala.codigo, situacao: schema.reserva.situacao })
          .from(schema.reserva)
          .innerJoin(schema.sala, eq(schema.sala.id, schema.reserva.salaId))
          .where(eq(schema.reserva.reservaRecorrenteId, linha.reservaRecorrenteId))
          .orderBy(asc(schema.reserva.data), asc(schema.reserva.id))
      : []
    return {
      ...reserva,
      capacidade: sala.capacidade,
      defeitos: sala.defeitos,
      registradaEm: linha.criadoEm.toISOString(),
      outrasDatasDaSerie: irmas.filter((r) => r.id !== id),
    }
  },
})

/** O que a reserva faria, sem gravar: as datas livres, as com uso e o aviso de capacidade (RF078, RN39). */
export const previaDaReserva = consulta({
  area: "disponibilidade_e_reservas",
  entrada: c.previaDaReserva,
  executar: (ctx, { salaId, faixaIds, quando, participantesPrevistos }) =>
    montarPrevia(ctx.db, { salaId, faixaIds, datas: datasDe(quando), participantes: participantesPrevistos ?? null }),
})

/**
 * Registra a reserva numa data ou a série (RF074, RF077, RF079). As datas com
 * uso saem (`retirar`) ou vão para outra sala (`outraSala`); se alguma data
 * ganhou uso depois da prévia, nada é gravado (RN31, RNF012).
 */
export const registrarReserva = alteracao({
  area: "disponibilidade_e_reservas",
  entrada: c.registrarReserva,
  async executar(ctx, p): Promise<c.ReservasGravadas> {
    const datas = datasDe(p.quando)
    const escolhidas = [...p.retirar, ...p.outraSala.map((o) => o.data)]
    const estranhas = [...new Set(escolhidas.filter((d) => !datas.includes(d)))]
    if (estranhas.length) {
      throw new RegraRecusada(`${listaPorExtenso(estranhas.map(emBr))} não ${estranhas.length === 1 ? "está" : "estão"} entre as datas da reserva.`)
    }
    if (new Set(escolhidas).size !== escolhidas.length) {
      throw new RegraRecusada("Cada data com uso sai da reserva ou vai para uma outra sala, uma coisa só.")
    }
    const outra = new Map(p.outraSala.map((o) => [o.data, o.salaId]))
    const efetivas = datas.filter((d) => !p.retirar.includes(d)).map((d) => ({ data: d, salaId: outra.get(d) ?? p.salaId }))
    if (efetivas.length === 0) throw new RegraRecusada("Nenhuma data ficou na reserva. Mantenha ao menos uma.")
    const porSala = new Map<number, string[]>()
    for (const e of efetivas) porSala.set(e.salaId, [...(porSala.get(e.salaId) ?? []), e.data])
    const pedido = { faixaIds: p.faixaIds, participantes: p.participantesPrevistos, confirmarCapacidade: p.confirmarCapacidade }

    // Fora da transação, para recusar sem travar nada; dentro, de novo, com as salas travadas.
    const antes = await conferirGravacao(ctx.db, porSala, pedido)
    const { sala } = antes.get(p.salaId) ?? [...antes.values()][0]
    const emSerie = p.quando.repeticao !== "uma_data" && efetivas.length > 1
    const ids = await comAutor(
      ctx.db,
      ctx.usuario.id,
      async (tx) => {
        await travarSalas(tx, [...porSala.keys()])
        const preparados = await conferirGravacao(tx, porSala, pedido)
        let serieId: number | null = null
        if (emSerie) {
          const q = p.quando
          const [nova] = await tx
            .insert(schema.reservaRecorrente)
            .values(q.repeticao === "toda_semana" ? { tipo: "toda_semana", diaSemana: diaDaSemana(q.de), de: q.de, ate: q.ate } : { tipo: "datas_avulsas" })
            .returning({ id: schema.reservaRecorrente.id })
          serieId = nova.id
        }
        const gravadas: number[] = []
        for (const e of efetivas) {
          const { sala: daData, semestre } = preparados.get(e.salaId)!
          const [nova] = await tx
            .insert(schema.reserva)
            .values({
              semestreId: semestre.id,
              salaId: e.salaId,
              data: e.data,
              ...dadosDaGravacao(p),
              acimaCapacidadeConfirmada: daData.capacidade !== null && p.participantesPrevistos > daData.capacidade,
              reservaRecorrenteId: serieId,
            })
            .returning({ id: schema.reserva.id })
          await tx
            .insert(schema.reservaFaixa)
            .values(p.faixaIds.map((faixaHorarioId) => ({ reservaId: nova.id, faixaHorarioId, salaId: e.salaId, data: e.data, situacao: "ativa" as const })))
          gravadas.push(nova.id)
        }
        return gravadas
      },
      { detalhe: emSerie ? `Série de ${efetivas.length} reservas da ${sala.codigo}` : `Reserva da ${sala.codigo} em ${emBr(efetivas[0].data)}` },
    )
    const reservas = await lerReservas(ctx.db, ids)
    return { reservas, serie: reservas[0].serie, retiradas: [...p.retirar].sort((a, b) => a.localeCompare(b)) }
  },
})

/** As reservas que a alteração muda: a da data, ou as da série de hoje em diante. */
export async function alvosDaAlteracao(db: Executor, atual: LinhaDaReserva, escopo: "data" | "serie") {
  if (escopo === "data") return [atual]
  if (!atual.reservaRecorrenteId) throw new RegraRecusada("A reserva não faz parte de uma série. Altere só esta data.")
  return db
    .select()
    .from(schema.reserva)
    .where(and(eq(schema.reserva.reservaRecorrenteId, atual.reservaRecorrenteId), eq(schema.reserva.situacao, "ativa"), gte(schema.reserva.data, hoje())))
    .orderBy(asc(schema.reserva.data), asc(schema.reserva.id))
}

type PedidoDeAlteracao = z.output<typeof c.previaDaAlteracao>

/** As datas e a sala da alteração, sem gravar. */
async function planoDaAlteracao(db: Executor, p: PedidoDeAlteracao) {
  const atual = await lerLinhaDaReserva(db, p.id)
  exigirQueSePossaMudar(atual)
  const alvos = await alvosDaAlteracao(db, atual, p.escopo)
  return { atual, alvos, datas: p.escopo === "data" ? [p.data] : alvos.map((a) => a.data) }
}

/** O que a alteração faria, sem gravar: as datas na sala nova, sem contar a própria reserva como conflito. */
export const previaDaAlteracao = consulta({
  area: "disponibilidade_e_reservas",
  entrada: c.previaDaAlteracao,
  async executar(ctx, p): Promise<c.PreviaDaReserva> {
    const { alvos, datas } = await planoDaAlteracao(ctx.db, p)
    return montarPrevia(ctx.db, {
      salaId: p.salaId,
      faixaIds: p.faixaIds,
      datas,
      participantes: p.participantesPrevistos ?? null,
      ignorar: alvos.map((a) => a.id),
    })
  },
})

/**
 * Altera a reserva numa data, que sai da série como no protótipo, ou as datas
 * da série de hoje em diante, que mantêm cada uma a sua data (RF080). Passa de
 * novo pela conferência; a alteração fica no histórico.
 */
export const alterarReserva = alteracao({
  area: "disponibilidade_e_reservas",
  entrada: c.alterarReserva,
  async executar(ctx, p): Promise<Lista<c.ReservaDaLista>> {
    const { atual, alvos } = await planoDaAlteracao(ctx.db, p)
    const ids = alvos.map((a) => a.id)
    const datasDe = (reservas: { data: string }[]) => (p.escopo === "data" ? [p.data] : reservas.map((r) => r.data))
    const pedido = { faixaIds: p.faixaIds, participantes: p.participantesPrevistos, confirmarCapacidade: p.confirmarCapacidade, ignorar: ids }
    await conferirGravacao(ctx.db, new Map([[p.salaId, datasDe(alvos)]]), pedido)

    await comAutor(
      ctx.db,
      ctx.usuario.id,
      async (tx) => {
        // A reserva travada antes das salas: outra alteração ou um cancelamento esperam este terminar.
        const travadas = await tx.select().from(schema.reserva).where(inArray(schema.reserva.id, ids)).orderBy(asc(schema.reserva.id)).for("update")
        if (travadas.length !== ids.length) throw new NaoEncontrado("Uma das reservas não existe mais. Atualize a tela e tente de novo.")
        travadas.forEach(exigirQueSePossaMudar)
        // Na série, uma data que saiu dela (alterada sozinha) enquanto esta esperava não é regravada.
        if (p.escopo === "serie" && travadas.some((r) => r.reservaRecorrenteId !== atual.reservaRecorrenteId))
          throw new RegraRecusada("Uma das datas saiu da série enquanto você alterava. Atualize a tela e tente de novo.")
        await travarSalas(tx, [p.salaId, ...travadas.map((r) => r.salaId)])
        const { semestre, sala } = (await conferirGravacao(tx, new Map([[p.salaId, datasDe(travadas)]]), pedido)).get(p.salaId)!
        for (const r of travadas) {
          const data = p.escopo === "data" ? p.data : r.data
          await tx.delete(schema.reservaFaixa).where(eq(schema.reservaFaixa.reservaId, r.id))
          await tx
            .update(schema.reserva)
            .set({
              salaId: p.salaId,
              data,
              semestreId: semestre.id,
              ...dadosDaGravacao(p),
              acimaCapacidadeConfirmada: sala.capacidade !== null && p.participantesPrevistos > sala.capacidade,
              reservaRecorrenteId: p.escopo === "data" ? null : r.reservaRecorrenteId,
            })
            .where(eq(schema.reserva.id, r.id))
          await tx
            .insert(schema.reservaFaixa)
            .values(p.faixaIds.map((faixaHorarioId) => ({ reservaId: r.id, faixaHorarioId, salaId: p.salaId, data, situacao: "ativa" as const })))
        }
      },
      { detalhe: p.escopo === "data" ? `Reserva de ${emBr(atual.data)} alterada` : `Série alterada em ${ids.length} ${ids.length === 1 ? "data" : "datas"}` },
    )
    return { itens: await lerReservas(ctx.db, ids) }
  },
})

/** Cancela a reserva com motivo; ela fica no histórico, e a sala volta a ficar livre (RF080, RN41). */
export const cancelarReserva = alteracao({
  area: "disponibilidade_e_reservas",
  entrada: c.cancelarReserva,
  async executar(ctx, { id, motivo }): Promise<c.ReservaDaLista> {
    exigirQueSePossaMudar(await lerLinhaDaReserva(ctx.db, id))
    await comAutor(
      ctx.db,
      ctx.usuario.id,
      async (tx) => {
        const [travada] = await tx.select().from(schema.reserva).where(eq(schema.reserva.id, id)).for("update")
        if (!travada) throw new NaoEncontrado("Reserva não encontrada. Atualize a tela e tente de novo.")
        exigirQueSePossaMudar(travada)
        await tx
          .update(schema.reserva)
          .set({ situacao: "cancelada", motivoCancelamento: motivo, canceladaEm: new Date(), canceladaPor: ctx.usuario.id })
          .where(eq(schema.reserva.id, id))
      },
      { detalhe: `Reserva cancelada: ${motivo}` },
    )
    return (await lerReservas(ctx.db, [id]))[0]
  },
})

/** Cancela as datas da série de hoje em diante, com o mesmo motivo (RF079, RF080). */
export const cancelarSerie = alteracao({
  area: "disponibilidade_e_reservas",
  entrada: c.cancelarSerie,
  async executar(ctx, { serieId, motivo }): Promise<Lista<c.ReservaDaLista>> {
    const [serie] = await ctx.db.select().from(schema.reservaRecorrente).where(eq(schema.reservaRecorrente.id, serieId))
    if (!serie) throw new NaoEncontrado("Série de reservas não encontrada. Atualize a tela e tente de novo.")
    const ids = await comAutor(
      ctx.db,
      ctx.usuario.id,
      async (tx) => {
        const futuras = await tx
          .select({ id: schema.reserva.id })
          .from(schema.reserva)
          .where(and(eq(schema.reserva.reservaRecorrenteId, serieId), eq(schema.reserva.situacao, "ativa"), gte(schema.reserva.data, hoje())))
          .orderBy(asc(schema.reserva.id))
          .for("update")
        if (futuras.length === 0) throw new RegraRecusada("A série não tem reservas ativas de hoje em diante.", { regra: "RN56" })
        const ids = futuras.map((f) => f.id)
        await tx
          .update(schema.reserva)
          .set({ situacao: "cancelada", motivoCancelamento: motivo, canceladaEm: new Date(), canceladaPor: ctx.usuario.id })
          .where(inArray(schema.reserva.id, ids))
        return ids
      },
      { detalhe: `Série cancelada: ${motivo}` },
    )
    return { itens: await lerReservas(ctx.db, ids) }
  },
})
