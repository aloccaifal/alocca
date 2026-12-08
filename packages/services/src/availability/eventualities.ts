/**
 * Eventualidades (UC33, UC35 a UC38; RF082 a RF084, RF119 a RF121; RN31, RN34,
 * RN35, RN40, RN51, RN53 a RN56, RN58; RNF012).
 *
 * A eventualidade muda a agenda acadêmica só na data, sem mexer no horário nem
 * na alocação (RN35, RN51): turma fora numa data, aula que não vai ocorrer,
 * troca de sala numa data e remanejamento de aula. Liga-se à ocorrência
 * original (RN53), uma ativa por ocorrência (RN54). Desfazer não apaga (RN55).
 *
 * As exceções são da área de reservas; a troca e o remanejamento mudam a sala
 * da aula e pedem também alterar a Alocação, como no protótipo. A gravação
 * trava a turma e depois as salas, na ordem da alocação, e confere de novo.
 */
import { comAutor, type Executor, schema, travarSalas, type UsoDaSala, usosDaSala } from "@aloca/database"
import { alocacao, disponibilidade as c, type z } from "@aloca/contracts"
import { and, asc, eq, gte, lte } from "drizzle-orm"

import type { Contexto } from "../context"
import { Conflito, NaoEncontrado, RegraRecusada } from "../errors"
import { alteracao, consulta, exigir } from "../operation"
import { lerTurma, travarTurma } from "../allocation/classes"
import { exigirSemestreAberto, lerSemestre } from "../allocation/periods"
import { lerSala } from "../allocation/reference-room"
import { lerReservas } from "./bookings-read"
import { faixasOcupadas, ocorrenciasDaTurma } from "./class-whereabouts"
import { diaDaSemana, diasSemAulaEntre, emBr, exigirQueNaoPassou, faixaResumida, faixasPorExtenso, lerFaixas, listaPorExtenso } from "./common"
import { lerEventualidades } from "./eventualities-read"
import { chegadasNaData, ocorrenciasNaData, type Ocorrencia } from "./occurrences"
import { descreverUsos, usosPorExtenso } from "./uses"

type Pedido = z.output<typeof c.registrarEventualidade>
type Linha = typeof schema.eventualidade.$inferSelect

/** A troca de sala numa data e o remanejamento mudam a sala da aula: pedem também alterar a Alocação. */
function exigirQuemMudaASala(ctx: Contexto, tipo: c.TipoDeEventualidade) {
  if (tipo === "troca_na_data" || tipo === "remanejamento") exigir(ctx, "alocacao", "consultar_e_alterar")
}

async function lerLinha(db: Executor, id: number): Promise<Linha> {
  const [linha] = await db.select().from(schema.eventualidade).where(eq(schema.eventualidade.id, id))
  if (!linha) throw new NaoEncontrado("Eventualidade não encontrada. Atualize a tela e tente de novo.")
  return linha
}

async function lerUma(db: Executor, id: number) {
  const [lida] = await lerEventualidades(db, { ids: [id] })
  return lida
}

/** A turma da eventualidade: a da turma fora, ou a da disciplina da aula. */
async function turmaDaLinha(db: Executor, linha: Linha) {
  if (linha.turmaId) return linha.turmaId
  const [dt] = await db.select({ turmaId: schema.disciplinaTurma.turmaId }).from(schema.disciplinaTurma).where(eq(schema.disciplinaTurma.id, linha.disciplinaTurmaId!))
  return dt.turmaId
}

/** A data no semestre, sem ser passada (RN56) nem dia sem aula (RN58). */
async function conferirData(db: Executor, data: string, semestre: { id: number; codigo: string; inicio: string; fim: string }, oQue: string) {
  exigirQueNaoPassou([data], oQue)
  if (data < semestre.inicio || data > semestre.fim) {
    throw new RegraRecusada(`${oQue} ${emBr(data)} fica fora do semestre ${semestre.codigo} (${emBr(semestre.inicio)} a ${emBr(semestre.fim)}).`)
  }
  if (diaDaSemana(data) === 7) throw new RegraRecusada(`${oQue} ${emBr(data)} é domingo: não há aula.`)
  const [semAula] = await db
    .select({ motivo: schema.diaSemAula.motivo })
    .from(schema.diaSemAula)
    .where(and(eq(schema.diaSemAula.semestreId, semestre.id), eq(schema.diaSemAula.data, data)))
  if (semAula) {
    throw new RegraRecusada(`${emBr(data)} é dia sem aula (${semAula.motivo}): a agenda só aceita reservas nessa data (RN58).`, { regra: "RN58" })
  }
}

/** "Essa aula já tem uma troca de sala numa data em 22/04 (Ar-condicionado)." */
function jaTem(oc: Ocorrencia, data: string) {
  const ev = oc.eventualidade!
  if (ev.tipo === "turma_fora") {
    return `A ${oc.turma.nome} já está fora numa data em ${emBr(data)} (${ev.motivo}): as aulas dela não ocorrem. Desfaça a exceção antes de registrar outra (RN54).`
  }
  return `A ${oc.disciplina} da ${oc.turma.nome} já tem ${c.ROTULO_DO_TIPO_DE_EVENTUALIDADE[ev.tipo].toLowerCase()} em ${emBr(data)} (${ev.motivo}). Desfaça a eventualidade antes de registrar outra (RN54).`
}

/** Os usos da sala que impedem a aula na data e nas faixas, menos os ignorados (RN31). */
async function usosNaSala(db: Executor, salaId: number, data: string, faixaIds: readonly number[], ignorarAula?: number) {
  const faixas = new Set(faixaIds)
  return (await usosDaSala(db, salaId, data, data)).filter(
    (u) => faixas.has(u.faixaHorarioId) && !(u.tipo === "aula" && u.referenciaId === ignorarAula),
  )
}

/** A recusa diz qual é o uso que já está na sala: turma e disciplina ou reserva, dia e faixa (RF048). */
async function conflitoNaSala(db: Executor, codigo: string, data: string, usos: UsoDaSala[]) {
  return new Conflito(`A ${codigo} já tem uso em ${emBr(data)} nessa faixa de horário (RN31): ${await usosPorExtenso(db, usos)}. Escolha outra sala.`, {
    regra: "RN31",
    conflitos: usos,
  })
}

/** A sala de destino existe, está ativa (RN11) e está livre na data e nas faixas (RN31). */
async function conferirDestino(db: Executor, salaId: number, data: string, faixaIds: readonly number[], ignorarAula?: number) {
  const sala = await lerSala(db, salaId)
  if (sala.situacao !== "ativa") throw new RegraRecusada(`A ${sala.codigo} está desativada (RN11).`, { regra: "RN11" })
  const usos = await usosNaSala(db, salaId, data, faixaIds, ignorarAula)
  if (usos.length) throw await conflitoNaSala(db, sala.codigo, data, usos)
  return sala
}

interface Preparada {
  semestreId: number
  turmaId: number
  /** As salas travadas antes de gravar, em ordem de id. */
  salas: number[]
  valores: typeof schema.eventualidade.$inferInsert
  ocorrencias: { faixaHorarioId: number; disciplinaTurmaId: number }[]
  faixasDestino: number[]
  detalhe: string
}

/** Confere o pedido e diz o que gravar. Roda antes da transação e de novo dentro dela, com as travas. */
async function preparar(db: Executor, p: Pedido, usuarioId: number): Promise<Preparada> {
  if (p.tipo === "turma_fora") {
    const turma = await lerTurma(db, p.turmaId)
    const semestre = await lerSemestre(db, turma.semestreId)
    exigirSemestreAberto(semestre)
    await conferirData(db, p.data, semestre, "A data")
    const turnoId = p.turnoId ?? turma.turnoId
    const [turno] = await db.select().from(schema.turno).where(eq(schema.turno.id, turnoId))
    if (!turno) throw new NaoEncontrado("Turno não encontrado. Atualize a tela e tente de novo.")
    const doTurno = (await ocorrenciasNaData(db, p.data, { turmaIds: [turma.id] })).ocorrencias.filter((o) => o.faixa.turnoId === turnoId)
    if (doTurno.length === 0) throw new RegraRecusada(`A ${turma.nome} não tem aula na ${turno.nome.toLowerCase()} de ${emBr(p.data)}.`)
    const comEventualidade = doTurno.find((o) => o.eventualidade)
    if (comEventualidade) throw new RegraRecusada(jaTem(comEventualidade, p.data), { regra: "RN54" })
    // Uma aula remanejada que chega no turno também é da turma: com ela, a turma não está fora (o inverso já é recusado no remanejamento).
    const chegada = (await chegadasNaData(db, p.data, { turmaIds: [turma.id] })).find((x) => x.faixas.some((f) => f.turnoId === turnoId))
    if (chegada) {
      throw new RegraRecusada(
        `A ${turma.nome} recebe ${chegada.disciplina} remanejada na ${turno.nome.toLowerCase()} de ${emBr(p.data)} (${chegada.motivo}). Desfaça o remanejamento antes de registrar a turma fora.`,
      )
    }
    return {
      semestreId: semestre.id,
      turmaId: turma.id,
      salas: [],
      valores: { semestreId: semestre.id, tipo: "turma_fora", motivo: p.motivo, data: p.data, turmaId: turma.id, turnoId, registradaPor: usuarioId },
      ocorrencias: [],
      faixasDestino: [],
      detalhe: `${c.ROTULO_DO_TIPO_DE_EVENTUALIDADE.turma_fora}: ${turma.nome}, ${turno.nome.toLowerCase()} de ${emBr(p.data)}`,
    }
  }

  // Aula que não vai ocorrer, troca de sala numa data ou remanejamento: a ocorrência é a aula, a data e as faixas (RN53).
  const [aula] = await db.select().from(schema.aula).where(eq(schema.aula.id, p.aulaId))
  if (!aula) throw new NaoEncontrado("A aula não está mais na turma. Atualize a tela.")
  const [dt] = await db.select().from(schema.disciplinaTurma).where(eq(schema.disciplinaTurma.id, aula.disciplinaTurmaId))
  const turma = await lerTurma(db, dt.turmaId)
  const semestre = await lerSemestre(db, turma.semestreId)
  exigirSemestreAberto(semestre)
  await conferirData(db, p.data, semestre, "A data")
  const vale = aula.vigenteDesde <= p.data && (aula.vigenteAte === null || aula.vigenteAte >= p.data)
  if (diaDaSemana(p.data) !== aula.diaSemana || !vale) {
    throw new RegraRecusada(`A aula não acontece em ${emBr(p.data)}: ela é na ${alocacao.ROTULO_DO_DIA[aula.diaSemana]}${vale ? "" : ", e não vale nessa data"}.`)
  }
  const daTurma = (await ocorrenciasNaData(db, p.data, { turmaIds: [turma.id] })).ocorrencias
  const daAula = daTurma.filter((o) => o.aulaId === aula.id)
  const alvo = daAula.filter((o) => p.faixaIds.includes(o.faixa.id))
  if (alvo.length !== p.faixaIds.length) throw new RegraRecusada("Escolha faixas de horário da própria aula.")
  const comEventualidade = alvo.find((o) => o.eventualidade)
  if (comEventualidade) throw new RegraRecusada(jaTem(comEventualidade, p.data), { regra: "RN54" })
  const disciplina = alvo[0].disciplina
  const quando = `${turma.nome}, ${disciplina}, ${emBr(p.data)}, ${faixasPorExtenso(alvo.map((o) => o.faixa))}`
  const base = {
    semestreId: semestre.id,
    turmaId: turma.id,
    ocorrencias: p.faixaIds.map((faixaHorarioId) => ({ faixaHorarioId, disciplinaTurmaId: dt.id })),
  }
  const valores = { semestreId: semestre.id, motivo: p.motivo, data: p.data, disciplinaTurmaId: dt.id, registradaPor: usuarioId }

  if (p.tipo === "aula_nao_ocorre") {
    return {
      ...base,
      salas: [],
      valores: { ...valores, tipo: "aula_nao_ocorre" },
      faixasDestino: [],
      detalhe: `${c.ROTULO_DO_TIPO_DE_EVENTUALIDADE.aula_nao_ocorre}: ${quando}`,
    }
  }

  const deOrigem = alvo[0].salas.map((s) => s.codigo).join(" e ") || "sem sala"
  if (p.tipo === "troca_na_data") {
    if (alvo.some((o) => o.salas.some((s) => s.id === p.salaId))) {
      const { codigo } = await lerSala(db, p.salaId)
      throw new RegraRecusada(`A aula já está na ${codigo} em ${emBr(p.data)}.`)
    }
    const destino = await conferirDestino(db, p.salaId, p.data, p.faixaIds)
    return {
      ...base,
      salas: [destino.id],
      valores: { ...valores, tipo: "troca_na_data", salaDestinoId: destino.id },
      faixasDestino: [],
      detalhe: `${c.ROTULO_DO_TIPO_DE_EVENTUALIDADE.troca_na_data}: ${quando}, ${deOrigem} → ${destino.codigo}`,
    }
  }

  // Remanejamento: outra data ou faixa do semestre, com a sala e a turma livres no destino (RF121).
  await conferirData(db, p.dataDestino, semestre, "A data de destino")
  const destinos = await lerFaixas(db, { ids: p.faixaDestinoIds })
  if (destinos.length !== p.faixaDestinoIds.length || destinos.some((f) => f.semestreId !== semestre.id)) {
    throw new RegraRecusada("Uma das faixas de destino não é deste semestre. Atualize a tela e tente de novo.")
  }
  if (new Set(destinos.map((f) => f.turnoId)).size > 1) throw new RegraRecusada("As faixas de destino são de um turno só, como as de uma aula.")
  if (destinos.length !== p.faixaIds.length) {
    throw new RegraRecusada(`Escolha ${p.faixaIds.length} ${p.faixaIds.length === 1 ? "faixa" : "faixas"} de destino, como a aula que muda.`)
  }
  const mesmaData = p.dataDestino === p.data
  const mesmasFaixas = mesmaData && p.faixaDestinoIds.every((f) => p.faixaIds.includes(f))
  if (mesmasFaixas && alvo.some((o) => o.salas.some((s) => s.id === p.salaId))) {
    throw new RegraRecusada("O destino é a própria aula: escolha outra data, faixa de horário ou sala.")
  }

  // A turma não pode ter outra aula no destino, nem estar fora numa data nesse turno.
  // Na mesma data, as faixas que a aula deixa não contam: ela sai delas.
  const naDataDestino = await ocorrenciasDaTurma(db, turma.id, p.dataDestino)
  const choque = faixasOcupadas(naDataDestino.itens).find((i) =>
    i.faixas.some((f) => p.faixaDestinoIds.includes(f.id) && !(mesmaData && i.aulaId === aula.id && p.faixaIds.includes(f.id))),
  )
  if (choque) throw new RegraRecusada(`A ${turma.nome} já tem ${choque.disciplina} nesse horário em ${emBr(p.dataDestino)}.`)
  const fora = naDataDestino.itens.find((i) => i.situacao === "turma_fora" && i.faixas.some((f) => f.turnoId === destinos[0].turnoId))
  if (fora) throw new RegraRecusada(`A ${turma.nome} está fora numa data em ${emBr(p.dataDestino)} (${fora.eventualidade!.motivo}).`)

  const destino = await conferirDestino(db, p.salaId, p.dataDestino, p.faixaDestinoIds, mesmaData ? aula.id : undefined)
  return {
    ...base,
    salas: [destino.id],
    valores: { ...valores, tipo: "remanejamento", salaDestinoId: destino.id, dataDestino: p.dataDestino },
    faixasDestino: p.faixaDestinoIds,
    detalhe: `${c.ROTULO_DO_TIPO_DE_EVENTUALIDADE.remanejamento}: ${quando} → ${emBr(p.dataDestino)}, ${faixasPorExtenso(destinos)}, ${destino.codigo}`,
  }
}

// ---------------------------------------------------------------------------
// Desfazer (UC38; RF084; RN40, RN55, RN56)
// ---------------------------------------------------------------------------

/** O que voltar e o que já está nas faixas que a aula volta a ocupar, nas salas de origem. */
async function planoDoDesfazer(db: Executor, linha: Linha, turmaId: number) {
  const { ocorrencias } = await ocorrenciasNaData(db, linha.data, { turmaIds: [turmaId] })
  const voltam = ocorrencias.filter((o) => o.eventualidade?.id === linha.id)
  const grupos: c.PreviaDoDesfazer["voltam"] = []
  for (const oc of voltam) {
    for (const sala of oc.salas.length ? oc.salas : [null]) {
      const chave = (g: c.PreviaDoDesfazer["voltam"][number]) => g.disciplina === oc.disciplina && g.sala?.id === sala?.id
      const grupo = grupos.find(chave)
      if (grupo) grupo.faixas.push(faixaResumida(oc.faixa))
      else grupos.push({ turma: { id: oc.turma.id, nome: oc.turma.nome }, disciplina: oc.disciplina, sala: sala && { id: sala.id, codigo: sala.codigo }, faixas: [faixaResumida(oc.faixa)] })
    }
  }
  const conflitos: c.PreviaDoDesfazer["conflitos"] = []
  for (const g of grupos) {
    if (!g.sala) continue
    const faixas = new Map(g.faixas.map((f) => [f.id, f]))
    // O destino da própria eventualidade (remanejamento na mesma sala e data) sai junto ao desfazer: não é conflito.
    const usos = (await usosNaSala(db, g.sala.id, linha.data, [...faixas.keys()])).filter(
      (u) => !((u.tipo === "remanejamento" || u.tipo === "troca_na_data") && u.referenciaId === linha.id),
    )
    for (const uso of await descreverUsos(db, usos, faixas)) conflitos.push({ ...uso, sala: g.sala })
  }
  return { voltam: grupos, conflitos }
}

/**
 * A aula que volta ocupa de novo as faixas de origem: a turma não pode ter
 * outra aula nelas na data, como ao registrar. As ocorrências da própria
 * eventualidade não contam. Não é aviso do RN40: recusa.
 */
async function exigirTurmaLivreAoDesfazer(db: Executor, linha: Linha, turmaId: number, voltam: c.PreviaDoDesfazer["voltam"]) {
  const faixas = new Set(voltam.flatMap((g) => g.faixas.map((f) => f.id)))
  if (faixas.size === 0) return
  const { itens } = await ocorrenciasDaTurma(db, turmaId, linha.data)
  const choque = faixasOcupadas(itens).find((i) => i.eventualidade?.id !== linha.id && i.faixas.some((f) => faixas.has(f.id)))
  if (choque) {
    throw new RegraRecusada(
      `A ${voltam[0].turma.nome} já tem ${choque.disciplina} nesse horário em ${emBr(linha.data)}, e a aula não pode voltar para ele. Desfaça antes o que levou ${choque.disciplina} para essa faixa.`,
    )
  }
}

/** "Reserva: Evento (Coordenação de Turismo), na BPRI-1-03, 3ª e 4ª aulas da manhã, usa..." (RN40). */
function avisoDoDesfazer(conflitos: c.PreviaDoDesfazer["conflitos"]) {
  if (conflitos.length === 0) return null
  const porUso = new Map<string, { descricao: string; sala: string; faixas: c.FaixaResumida[] }>()
  for (const x of conflitos) {
    const chave = `${x.tipo}:${x.referenciaId}:${x.sala.id}`
    const atual = porUso.get(chave)
    if (atual) atual.faixas.push(x.faixa)
    else porUso.set(chave, { descricao: x.descricao, sala: x.sala.codigo, faixas: [x.faixa] })
  }
  const usos = [...porUso.values()].map((u) => `${u.descricao}, na ${u.sala}, ${faixasPorExtenso(u.faixas)}`)
  // A vírgula fecha o trecho intercalado ("na sala, faixas") antes do verbo.
  return `${listaPorExtenso(usos)}, ${usos.length === 1 ? "usa" : "usam"} as faixas de horário que a eventualidade liberou. Avise quem reservou ou troque a reserva de sala antes (RN40).`
}

/** Só a eventualidade ativa, de data que não passou, se desfaz (RN56). */
function exigirQueSePossaDesfazer(linha: Linha) {
  if (linha.situacao === "desfeita") throw new RegraRecusada("A eventualidade já foi desfeita.", { regra: "RN55" })
  exigirQueNaoPassou([linha.data])
  if (linha.dataDestino) exigirQueNaoPassou([linha.dataDestino], "A data de destino")
}

// ---------------------------------------------------------------------------
// Operações
// ---------------------------------------------------------------------------

/**
 * As eventualidades de um dia ou período, ativas e desfeitas, com os dias sem
 * aula, as salas indisponíveis e as reservas ativas, como a lista da agenda.
 */
export const eventualidadesDoPeriodo = consulta({
  area: "disponibilidade_e_reservas",
  entrada: c.eventualidadesDoPeriodo,
  async executar(ctx, f): Promise<c.EventualidadesDoPeriodo> {
    const { indisponibilidadeSala: ind, sala, reserva } = schema
    const [eventualidades, semAula, indisponibilidades, reservas] = await Promise.all([
      lerEventualidades(ctx.db, f),
      diasSemAulaEntre(ctx.db, f.de, f.ate),
      ctx.db
        .select({ id: ind.id, sala: { id: sala.id, codigo: sala.codigo }, de: ind.de, ate: ind.ate, motivo: ind.motivo })
        .from(ind)
        .innerJoin(sala, eq(sala.id, ind.salaId))
        .where(and(lte(ind.de, f.ate), gte(ind.ate, f.de), f.salaId ? eq(ind.salaId, f.salaId) : undefined))
        .orderBy(asc(ind.de), asc(sala.codigo)),
      // A reserva não é de uma turma: com o filtro de turma, fica de fora.
      f.turmaId
        ? Promise.resolve([])
        : ctx.db
            .select({ id: reserva.id })
            .from(reserva)
            .where(and(eq(reserva.situacao, "ativa"), gte(reserva.data, f.de), lte(reserva.data, f.ate), f.salaId ? eq(reserva.salaId, f.salaId) : undefined)),
    ])
    return {
      diasSemAula: [...semAula].map(([data, motivo]) => ({ data, motivo })),
      indisponibilidades,
      eventualidades: eventualidades.sort((a, b) => a.data.localeCompare(b.data) || (a.faixas[0]?.ordem ?? 0) - (b.faixas[0]?.ordem ?? 0) || a.id - b.id),
      reservas: await lerReservas(ctx.db, reservas.map((r) => r.id)),
    }
  },
})

/**
 * Registra a exceção, a troca de sala numa data ou o remanejamento, só para a
 * ocorrência (RF082, RF083, RF119 a RF121). Recusa data passada (RN56), dia sem
 * aula (RN58), ocorrência que já tem eventualidade ativa (RN54) e destino com
 * uso (RN31).
 */
export const registrarEventualidade = alteracao({
  area: "disponibilidade_e_reservas",
  entrada: c.registrarEventualidade,
  async executar(ctx, p): Promise<c.EventualidadeDaLista> {
    exigirQuemMudaASala(ctx, p.tipo)
    const antes = await preparar(ctx.db, p, ctx.usuario.id)
    const id = await comAutor(
      ctx.db,
      ctx.usuario.id,
      async (tx) => {
        // A turma antes das salas, como na alocação: duas eventualidades da turma passam em fila.
        await travarTurma(tx, antes.turmaId)
        await travarSalas(tx, antes.salas)
        const pronta = await preparar(tx, p, ctx.usuario.id)
        const [nova] = await tx.insert(schema.eventualidade).values(pronta.valores).returning({ id: schema.eventualidade.id })
        if (pronta.ocorrencias.length) {
          await tx
            .insert(schema.eventualidadeOcorrencia)
            .values(pronta.ocorrencias.map((o) => ({ eventualidadeId: nova.id, ...o, data: p.data, situacao: "ativa" as const })))
        }
        if (pronta.faixasDestino.length) {
          await tx.insert(schema.eventualidadeFaixaDestino).values(pronta.faixasDestino.map((faixaHorarioId) => ({ eventualidadeId: nova.id, faixaHorarioId })))
        }
        return nova.id
      },
      { detalhe: antes.detalhe },
    )
    return lerUma(ctx.db, id)
  },
})

/**
 * Troca o motivo da eventualidade ativa que não passou. A data, a turma e as
 * faixas não mudam: para isso, desfaz-se e registra-se outra (UC35).
 */
export const alterarMotivoDaEventualidade = alteracao({
  area: "disponibilidade_e_reservas",
  entrada: c.alterarMotivoDaEventualidade,
  async executar(ctx, { id, motivo }): Promise<c.EventualidadeDaLista> {
    const linha = await lerLinha(ctx.db, id)
    exigirQuemMudaASala(ctx, linha.tipo)
    exigirQueSePossaDesfazer(linha)
    if (linha.motivo === motivo) return lerUma(ctx.db, id)
    await comAutor(
      ctx.db,
      ctx.usuario.id,
      async (tx) => {
        const [travada] = await tx.select().from(schema.eventualidade).where(eq(schema.eventualidade.id, id)).for("update")
        exigirQueSePossaDesfazer(travada)
        await tx.update(schema.eventualidade).set({ motivo }).where(eq(schema.eventualidade.id, id))
      },
      { detalhe: `Motivo alterado: ${linha.motivo} → ${motivo}` },
    )
    return lerUma(ctx.db, id)
  },
})

/** O que desfazer faria, sem gravar: as aulas que voltam e os usos que já estão nas faixas delas (RF084, RN40). */
export const previaDoDesfazer = consulta({
  area: "disponibilidade_e_reservas",
  entrada: c.daEventualidade,
  async executar(ctx, { id }): Promise<c.PreviaDoDesfazer> {
    const linha = await lerLinha(ctx.db, id)
    const turmaId = await turmaDaLinha(ctx.db, linha)
    const { voltam, conflitos } = await planoDoDesfazer(ctx.db, linha, turmaId)
    await exigirTurmaLivreAoDesfazer(ctx.db, linha, turmaId, voltam)
    const aviso = avisoDoDesfazer(conflitos)
    return { eventualidade: await lerUma(ctx.db, id), voltam, conflitos, precisaConfirmar: aviso !== null, aviso }
  },
})

/**
 * Desfaz a eventualidade: a agenda volta ao horário e à alocação, e a
 * eventualidade fica gravada com quem desfez e quando (RN55). Os usos que a
 * prévia mostrou nas faixas que a aula volta a ocupar vêm em `conflitosVistos`;
 * um uso novo recusa o desfazer (RN40).
 */
export const desfazerEventualidade = alteracao({
  area: "disponibilidade_e_reservas",
  entrada: c.desfazerEventualidade,
  async executar(ctx, { id, conflitosVistos }): Promise<c.EventualidadeDaLista> {
    const linha = await lerLinha(ctx.db, id)
    exigirQuemMudaASala(ctx, linha.tipo)
    exigirQueSePossaDesfazer(linha)
    const turmaId = await turmaDaLinha(ctx.db, linha)
    const chave = (u: { tipo: string; referenciaId: number; salaId: number; faixaId: number }) => `${u.tipo}:${u.referenciaId}:${u.salaId}:${u.faixaId}`
    const vistos = new Set(conflitosVistos.map(chave))
    await comAutor(
      ctx.db,
      ctx.usuario.id,
      async (tx) => {
        await travarTurma(tx, turmaId)
        const [travada] = await tx.select().from(schema.eventualidade).where(eq(schema.eventualidade.id, id)).for("update")
        exigirQueSePossaDesfazer(travada)
        // As salas de origem, para onde as aulas voltam, travadas antes de conferir o uso de novo.
        const { voltam } = await planoDoDesfazer(tx, travada, turmaId)
        await travarSalas(tx, voltam.flatMap((g) => (g.sala ? [g.sala.id] : [])))
        // A espera pelas salas pode passar da meia-noite: a data é conferida de novo (RN56).
        exigirQueSePossaDesfazer(travada)
        const { conflitos } = await planoDoDesfazer(tx, travada, turmaId)
        await exigirTurmaLivreAoDesfazer(tx, travada, turmaId, voltam)
        if (conflitos.some((u) => !vistos.has(chave({ tipo: u.tipo, referenciaId: u.referenciaId, salaId: u.sala.id, faixaId: u.faixa.id })))) {
          throw new RegraRecusada(`${avisoDoDesfazer(conflitos)} Confira e confirme para desfazer mesmo assim.`, { regra: "RN40" })
        }
        await tx.update(schema.eventualidade).set({ situacao: "desfeita", desfeitaEm: new Date(), desfeitaPor: ctx.usuario.id }).where(eq(schema.eventualidade.id, id))
      },
      { detalhe: `${c.ROTULO_DO_TIPO_DE_EVENTUALIDADE[linha.tipo]} de ${emBr(linha.data)} desfeita` },
    )
    return lerUma(ctx.db, id)
  },
})
