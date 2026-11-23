/**
 * Ocorrências: as aulas numa data, como a grade e a alocação mandam, com a
 * eventualidade ativa de cada uma (glossário: Ocorrência; RN52, RN53, RN54).
 *
 * A ocorrência é a aula, a data e a faixa (B9). É a base da agenda, de onde
 * está a turma, das eventualidades e do desfazer. A agenda de cada sala vem de
 * `uso_da_sala`; as ocorrências dizem o que a grade teria e o que mudou.
 */
import { aulasForaDaSala, type Executor, schema } from "@aloca/database"
import type { alocacao, disponibilidade as c } from "@aloca/contracts"
import { and, eq, gte, inArray, isNull, lte, or } from "drizzle-orm"

import type { Semestre } from "../allocation/periods"
import { diaDaSemana, faixaResumida, lerFaixas, semestreDaData } from "./common"

/** A eventualidade ativa de uma ocorrência. */
export interface EventualidadeDaOcorrencia {
  id: number
  tipo: c.TipoDeEventualidade
  motivo: string
  salaDestino: { id: number; codigo: string } | null
  dataDestino: string | null
  faixasDestino: c.FaixaResumida[]
}

/** Uma aula numa faixa da data. */
export interface Ocorrencia {
  aulaId: number
  disciplinaTurmaId: number
  disciplina: string
  turma: { id: number; nome: string; turnoId: number }
  faixa: c.FaixaResumida
  /** As salas da aula na data, pela alocação (duas na turma dividida). */
  salas: { id: number; codigo: string; origem: alocacao.OrigemDaSala }[]
  /** A aula não usa a sala de referência (RN32). */
  foraDaSala: "laboratorio" | "disciplina_fora_da_sala" | null
  eventualidade: EventualidadeDaOcorrencia | null
}

export interface OcorrenciasDaData {
  /** O semestre da data; `null` fora dos semestres. */
  semestre: Semestre | null
  /** O motivo, quando é dia sem aula (RN36). */
  diaSemAula: string | null
  /** Em ordem de turno e faixa. No dia sem aula, nenhuma, a não ser com `mesmoNoDiaSemAula`. */
  ocorrencias: Ocorrencia[]
}

/** Salas de destino e faixas de destino das eventualidades. */
async function destinosDasEventualidades(db: Executor, linhas: { id: number; salaDestinoId: number | null }[]) {
  const ids = linhas.map((l) => l.id)
  const salaIds = [...new Set(linhas.flatMap((l) => (l.salaDestinoId ? [l.salaDestinoId] : [])))]
  const [salas, destinos] = await Promise.all([
    salaIds.length
      ? db.select({ id: schema.sala.id, codigo: schema.sala.codigo }).from(schema.sala).where(inArray(schema.sala.id, salaIds))
      : Promise.resolve([]),
    ids.length
      ? db.select().from(schema.eventualidadeFaixaDestino).where(inArray(schema.eventualidadeFaixaDestino.eventualidadeId, ids))
      : Promise.resolve([]),
  ])
  const faixas = new Map((await lerFaixas(db, { ids: [...new Set(destinos.map((d) => d.faixaHorarioId))] })).map((f) => [f.id, f]))
  return {
    sala: (id: number | null) => salas.find((s) => s.id === id) ?? null,
    faixas: (eventualidadeId: number) =>
      [...faixas.values()].filter((f) => destinos.some((d) => d.eventualidadeId === eventualidadeId && d.faixaHorarioId === f.id)).map(faixaResumida),
  }
}

/** As ocorrências das aulas na data, com a sala da alocação e a eventualidade ativa de cada uma. */
export async function ocorrenciasNaData(
  db: Executor,
  data: string,
  filtros: { turmaIds?: readonly number[]; mesmoNoDiaSemAula?: boolean } = {},
): Promise<OcorrenciasDaData> {
  const semestre = await semestreDaData(db, data)
  if (!semestre) return { semestre: null, diaSemAula: null, ocorrencias: [] }
  const [semAula] = await db
    .select({ motivo: schema.diaSemAula.motivo })
    .from(schema.diaSemAula)
    .where(and(eq(schema.diaSemAula.semestreId, semestre.id), eq(schema.diaSemAula.data, data)))
  const diaSemAula = semAula?.motivo ?? null
  if ((diaSemAula && !filtros.mesmoNoDiaSemAula) || (filtros.turmaIds && filtros.turmaIds.length === 0)) {
    return { semestre, diaSemAula, ocorrencias: [] }
  }

  const { aula, aulaFaixa, faixaHorario, turno, disciplinaTurma, disciplina, turma } = schema
  const linhas = await db
    .select({
      aulaId: aula.id,
      disciplinaTurmaId: aula.disciplinaTurmaId,
      disciplina: disciplina.nome,
      turma: { id: turma.id, nome: turma.nome, turnoId: turma.turnoId },
      faixa: { id: faixaHorario.id, ordem: faixaHorario.ordem, turnoId: faixaHorario.turnoId, turno: turno.nome, inicio: faixaHorario.inicio, fim: faixaHorario.fim },
      turnoOrdem: turno.ordem,
    })
    .from(aula)
    .innerJoin(aulaFaixa, eq(aulaFaixa.aulaId, aula.id))
    .innerJoin(faixaHorario, eq(faixaHorario.id, aulaFaixa.faixaHorarioId))
    .innerJoin(turno, eq(turno.id, faixaHorario.turnoId))
    .innerJoin(disciplinaTurma, eq(disciplinaTurma.id, aula.disciplinaTurmaId))
    .innerJoin(disciplina, eq(disciplina.id, disciplinaTurma.disciplinaId))
    .innerJoin(turma, eq(turma.id, disciplinaTurma.turmaId))
    .where(
      and(
        eq(turma.semestreId, semestre.id),
        eq(aula.diaSemana, diaDaSemana(data)),
        lte(aula.vigenteDesde, data),
        or(isNull(aula.vigenteAte), gte(aula.vigenteAte, data)),
        filtros.turmaIds ? inArray(turma.id, [...filtros.turmaIds]) : undefined,
      ),
    )
  if (linhas.length === 0) return { semestre, diaSemAula, ocorrencias: [] }

  const aulaIds = [...new Set(linhas.map((l) => l.aulaId))]
  const dtIds = [...new Set(linhas.map((l) => l.disciplinaTurmaId))]
  const turmaIds = [...new Set(linhas.map((l) => l.turma.id))]
  const { eventualidade: e, eventualidadeOcorrencia: eo } = schema
  const [alocacoes, fora, porOcorrencia, turmasFora] = await Promise.all([
    db
      .select({ aulaId: schema.alocacao.aulaId, id: schema.sala.id, codigo: schema.sala.codigo, origem: schema.alocacao.origem })
      .from(schema.alocacao)
      .innerJoin(schema.sala, eq(schema.sala.id, schema.alocacao.salaId))
      .where(
        and(
          inArray(schema.alocacao.aulaId, aulaIds),
          lte(schema.alocacao.vigenteDesde, data),
          or(isNull(schema.alocacao.vigenteAte), gte(schema.alocacao.vigenteAte, data)),
        ),
      ),
    aulasForaDaSala(db, aulaIds),
    db
      .select({
        disciplinaTurmaId: eo.disciplinaTurmaId,
        faixaHorarioId: eo.faixaHorarioId,
        id: e.id,
        tipo: e.tipo,
        motivo: e.motivo,
        salaDestinoId: e.salaDestinoId,
        dataDestino: e.dataDestino,
      })
      .from(eo)
      .innerJoin(e, eq(e.id, eo.eventualidadeId))
      .where(and(eq(eo.data, data), eq(eo.situacao, "ativa"), inArray(eo.disciplinaTurmaId, dtIds))),
    db
      .select({ id: e.id, tipo: e.tipo, motivo: e.motivo, turmaId: e.turmaId, turnoId: e.turnoId, salaDestinoId: e.salaDestinoId, dataDestino: e.dataDestino })
      .from(e)
      .where(and(eq(e.tipo, "turma_fora"), eq(e.situacao, "ativa"), eq(e.data, data), inArray(e.turmaId, turmaIds))),
  ])
  const destinos = await destinosDasEventualidades(db, [...porOcorrencia, ...turmasFora])
  const daOcorrencia = (linha: { id: number; tipo: c.TipoDeEventualidade; motivo: string; salaDestinoId: number | null; dataDestino: string | null }) => ({
    id: linha.id,
    tipo: linha.tipo,
    motivo: linha.motivo,
    salaDestino: destinos.sala(linha.salaDestinoId),
    dataDestino: linha.dataDestino,
    faixasDestino: destinos.faixas(linha.id),
  })

  const ocorrencias = linhas
    .sort((a, b) => a.turnoOrdem - b.turnoOrdem || a.faixa.ordem - b.faixa.ordem || a.turma.nome.localeCompare(b.turma.nome))
    .map((l): Ocorrencia => {
      const naOcorrencia = porOcorrencia.find((x) => x.disciplinaTurmaId === l.disciplinaTurmaId && x.faixaHorarioId === l.faixa.id)
      const turmaFora = turmasFora.find((x) => x.turmaId === l.turma.id && x.turnoId === l.faixa.turnoId)
      const evento = naOcorrencia ?? turmaFora
      return {
        aulaId: l.aulaId,
        disciplinaTurmaId: l.disciplinaTurmaId,
        disciplina: l.disciplina,
        turma: l.turma,
        faixa: { ...l.faixa, inicio: l.faixa.inicio.slice(0, 5), fim: l.faixa.fim.slice(0, 5) },
        salas: alocacoes
          .filter((a) => a.aulaId === l.aulaId)
          .map((a) => ({ id: a.id, codigo: a.codigo, origem: a.origem }))
          .sort((a, b) => a.codigo.localeCompare(b.codigo)),
        foraDaSala: fora.find((f) => f.aulaId === l.aulaId)?.motivo ?? null,
        eventualidade: evento ? daOcorrencia(evento) : null,
      }
    })
  return { semestre, diaSemAula, ocorrencias }
}

/** Uma aula que chega remanejada de outra data ou faixa de horário (RF121). */
export interface Chegada {
  eventualidadeId: number
  motivo: string
  disciplina: string
  turma: { id: number; nome: string }
  sala: { id: number; codigo: string }
  faixas: c.FaixaResumida[]
  de: { data: string; faixas: c.FaixaResumida[] }
}

/** Os remanejamentos ativos que trazem aulas para a data. */
export async function chegadasNaData(
  db: Executor,
  data: string,
  filtros: { turmaIds?: readonly number[]; salaIds?: readonly number[] } = {},
): Promise<Chegada[]> {
  const { eventualidade: e, disciplinaTurma, disciplina, turma, sala } = schema
  const linhas = await db
    .select({
      id: e.id,
      motivo: e.motivo,
      data: e.data,
      disciplina: disciplina.nome,
      turma: { id: turma.id, nome: turma.nome },
      sala: { id: sala.id, codigo: sala.codigo },
    })
    .from(e)
    .innerJoin(disciplinaTurma, eq(disciplinaTurma.id, e.disciplinaTurmaId))
    .innerJoin(disciplina, eq(disciplina.id, disciplinaTurma.disciplinaId))
    .innerJoin(turma, eq(turma.id, disciplinaTurma.turmaId))
    .innerJoin(sala, eq(sala.id, e.salaDestinoId))
    .where(
      and(
        eq(e.tipo, "remanejamento"),
        eq(e.situacao, "ativa"),
        eq(e.dataDestino, data),
        filtros.turmaIds ? inArray(turma.id, [...filtros.turmaIds]) : undefined,
        filtros.salaIds ? inArray(sala.id, [...filtros.salaIds]) : undefined,
      ),
    )
  if (linhas.length === 0) return []
  const ids = linhas.map((l) => l.id)
  const [destinos, origens] = await Promise.all([
    db.select().from(schema.eventualidadeFaixaDestino).where(inArray(schema.eventualidadeFaixaDestino.eventualidadeId, ids)),
    db
      .select({ eventualidadeId: schema.eventualidadeOcorrencia.eventualidadeId, faixaHorarioId: schema.eventualidadeOcorrencia.faixaHorarioId })
      .from(schema.eventualidadeOcorrencia)
      .where(inArray(schema.eventualidadeOcorrencia.eventualidadeId, ids)),
  ])
  const faixas = await lerFaixas(db, { ids: [...new Set([...destinos, ...origens].map((d) => d.faixaHorarioId))] })
  const das = (lista: { eventualidadeId: number; faixaHorarioId: number }[], id: number) =>
    faixas.filter((f) => lista.some((x) => x.eventualidadeId === id && x.faixaHorarioId === f.id)).map(faixaResumida)
  return linhas.map((l) => ({
    eventualidadeId: l.id,
    motivo: l.motivo,
    disciplina: l.disciplina,
    turma: l.turma,
    sala: l.sala,
    faixas: das(destinos, l.id),
    de: { data: l.data, faixas: das(origens, l.id) },
  }))
}
