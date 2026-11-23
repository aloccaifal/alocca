/**
 * Leitura das eventualidades (UC29, UC38; RF119, RF122; RN53, RN55, RN56, RN57),
 * comum à agenda, ao desfazer e às pendências.
 *
 * "Com ocorrência" e "sem ocorrência" não são gravados: saem da grade de hoje,
 * comparando a eventualidade com as aulas que valem na data dela (RN57).
 */
import { type Executor, schema } from "@aloca/database"
import type { disponibilidade as c } from "@aloca/contracts"
import { and, asc, eq, gte, inArray, isNotNull, lte, or, type SQL } from "drizzle-orm"

import { chaveDoNome, emIso, hoje } from "../common"
import { diaDaSemana, faixaResumida, lerFaixas } from "./common"

type Linha = typeof schema.eventualidade.$inferSelect

export interface FiltrosDaLeitura {
  ids?: readonly number[]
  /** No período, pela data original ou pela data de destino do remanejamento. */
  de?: string
  ate?: string
  /** Só pela data original, de hoje em diante (RN57). */
  aPartirDe?: string
  semestreId?: number
  turmaId?: number
  salaId?: number
  tipo?: c.TipoDeEventualidade
  situacao?: c.SituacaoDaEventualidade
  busca?: string
}

const vigenteEm = (aula: { vigenteDesde: string; vigenteAte: string | null }, data: string) =>
  aula.vigenteDesde <= data && (aula.vigenteAte === null || aula.vigenteAte >= data)

/** As eventualidades, com turma, disciplina, faixas, salas e se ainda têm ocorrência, em ordem de data. */
export async function lerEventualidades(db: Executor, filtros: FiltrosDaLeitura): Promise<c.EventualidadeDaLista[]> {
  if (filtros.ids && filtros.ids.length === 0) return []
  const e = schema.eventualidade
  const condicoes: (SQL | undefined)[] = [
    filtros.ids ? inArray(e.id, [...filtros.ids]) : undefined,
    filtros.semestreId ? eq(e.semestreId, filtros.semestreId) : undefined,
    filtros.tipo ? eq(e.tipo, filtros.tipo) : undefined,
    filtros.situacao ? eq(e.situacao, filtros.situacao) : undefined,
    filtros.aPartirDe ? gte(e.data, filtros.aPartirDe) : undefined,
    filtros.de && filtros.ate
      ? or(and(gte(e.data, filtros.de), lte(e.data, filtros.ate)), and(isNotNull(e.dataDestino), gte(e.dataDestino, filtros.de), lte(e.dataDestino, filtros.ate)))
      : undefined,
  ]
  const linhas: Linha[] = await db.select().from(e).where(and(...condicoes)).orderBy(asc(e.data), asc(e.id))
  if (linhas.length === 0) return []
  const ids = linhas.map((l) => l.id)

  const { disciplinaTurma, disciplina, turma, turno, aula, aulaFaixa, alocacao, sala, usuario, turmaSalaReferencia: v } = schema
  const dtIds = [...new Set(linhas.flatMap((l) => (l.disciplinaTurmaId ? [l.disciplinaTurmaId] : [])))]
  const disciplinas = dtIds.length
    ? await db
        .select({ id: disciplinaTurma.id, turmaId: disciplinaTurma.turmaId, nome: disciplina.nome })
        .from(disciplinaTurma)
        .innerJoin(disciplina, eq(disciplina.id, disciplinaTurma.disciplinaId))
        .where(inArray(disciplinaTurma.id, dtIds))
    : []
  const turmaDe = (l: Linha) => l.turmaId ?? disciplinas.find((d) => d.id === l.disciplinaTurmaId)!.turmaId
  const turmaIds = [...new Set(linhas.map(turmaDe))]
  const foraIds = [...new Set(linhas.filter((l) => l.tipo === "turma_fora").map((l) => l.turmaId!))]

  const [turmas, ocorrencias, destinos, usuarios, aulas, referencias] = await Promise.all([
    db.select({ id: turma.id, nome: turma.nome, turnoId: turma.turnoId }).from(turma).where(inArray(turma.id, turmaIds)),
    db.select().from(schema.eventualidadeOcorrencia).where(inArray(schema.eventualidadeOcorrencia.eventualidadeId, ids)),
    db.select().from(schema.eventualidadeFaixaDestino).where(inArray(schema.eventualidadeFaixaDestino.eventualidadeId, ids)),
    db
      .select({ id: usuario.id, nome: usuario.nome })
      .from(usuario)
      .where(inArray(usuario.id, [...new Set(linhas.flatMap((l) => [l.registradaPor, ...(l.desfeitaPor ? [l.desfeitaPor] : [])]))])),
    // As aulas das disciplinas e das turmas fora, para saber a sala liberada e se a ocorrência ainda existe.
    db
      .select({ aula, faixaId: aulaFaixa.faixaHorarioId, turnoId: schema.faixaHorario.turnoId, turmaId: disciplinaTurma.turmaId })
      .from(aula)
      .innerJoin(aulaFaixa, eq(aulaFaixa.aulaId, aula.id))
      .innerJoin(schema.faixaHorario, eq(schema.faixaHorario.id, aulaFaixa.faixaHorarioId))
      .innerJoin(disciplinaTurma, eq(disciplinaTurma.id, aula.disciplinaTurmaId))
      .where(
        or(
          dtIds.length ? inArray(aula.disciplinaTurmaId, dtIds) : undefined,
          foraIds.length ? inArray(disciplinaTurma.turmaId, foraIds) : undefined,
        ),
      ),
    foraIds.length
      ? db
          .select({ turmaId: v.turmaId, salaId: v.salaId, de: v.vigenteDesde, ate: v.vigenteAte, codigo: sala.codigo })
          .from(v)
          .innerJoin(sala, eq(sala.id, v.salaId))
          .where(inArray(v.turmaId, foraIds))
      : Promise.resolve([]),
  ])
  const aulaIds = [...new Set(aulas.map((a) => a.aula.id))]
  const salaIds = [...new Set(linhas.flatMap((l) => (l.salaDestinoId ? [l.salaDestinoId] : [])))]
  const [alocacoes, salas, faixas, turnos] = await Promise.all([
    aulaIds.length
      ? db
          .select({ aulaId: alocacao.aulaId, salaId: alocacao.salaId, de: alocacao.vigenteDesde, ate: alocacao.vigenteAte, codigo: sala.codigo })
          .from(alocacao)
          .innerJoin(sala, eq(sala.id, alocacao.salaId))
          .where(inArray(alocacao.aulaId, aulaIds))
      : Promise.resolve([]),
    salaIds.length ? db.select({ id: sala.id, codigo: sala.codigo }).from(sala).where(inArray(sala.id, salaIds)) : Promise.resolve([]),
    lerFaixas(db, { ids: [...new Set([...ocorrencias, ...destinos].map((x) => x.faixaHorarioId))] }),
    db.select({ id: turno.id, nome: turno.nome }).from(turno),
  ])
  const faixasDe = (lista: { eventualidadeId: number; faixaHorarioId: number }[], id: number) =>
    faixas.filter((f) => lista.some((x) => x.eventualidadeId === id && x.faixaHorarioId === f.id)).map(faixaResumida)
  const nomeDe = (id: number) => usuarios.find((u) => u.id === id)?.nome ?? ""
  const dia = hoje()
  // Todas as salas que cada eventualidade libera (a turma dividida usa duas), para o filtro por sala.
  const liberadasPor = new Map<number, number[]>()

  const lidas = linhas.map((l): c.EventualidadeDaLista => {
    const t = turmas.find((x) => x.id === turmaDe(l))!
    const daOcorrencia = faixasDe(ocorrencias, l.id)
    // As aulas da grade que estariam na data: do dia da semana da data, valendo nela.
    const naData = aulas.filter((a) => a.aula.diaSemana === diaDaSemana(l.data) && vigenteEm(a.aula, l.data))
    let salaLiberada: { id: number; codigo: string } | null = null
    let semOcorrencia = false
    if (l.tipo === "turma_fora") {
      // A turma fora libera as salas em que as aulas dela no turno estariam na data: a de referência,
      // um laboratório ou um ajuste. A de referência vem primeiro quando alguma aula a usa.
      const doTurno = naData.filter((a) => a.turmaId === l.turmaId && a.turnoId === l.turnoId)
      const salasDoTurno = alocacoes
        .filter((al) => doTurno.some((a) => a.aula.id === al.aulaId) && vigenteEm({ vigenteDesde: al.de, vigenteAte: al.ate }, l.data))
        .filter((al, i, todas) => todas.findIndex((x) => x.salaId === al.salaId) === i)
        .sort((a, b) => a.codigo.localeCompare(b.codigo))
      const referencia = referencias.find((r) => r.turmaId === l.turmaId && r.de <= l.data && (r.ate === null || r.ate >= l.data))
      const liberada = salasDoTurno.find((al) => al.salaId === referencia?.salaId) ?? salasDoTurno[0]
      salaLiberada = liberada ? { id: liberada.salaId, codigo: liberada.codigo } : null
      liberadasPor.set(l.id, salasDoTurno.map((al) => al.salaId))
      // A turma fora vale para as aulas da turma no turno; sem nenhuma, a eventualidade não tem efeito.
      semOcorrencia = doTurno.length === 0
    } else {
      const daAula = naData.filter((a) => a.aula.disciplinaTurmaId === l.disciplinaTurmaId && daOcorrencia.some((f) => f.id === a.faixaId))
      semOcorrencia = daOcorrencia.some((f) => !daAula.some((a) => a.faixaId === f.id))
      const alocadas = alocacoes
        .filter((al) => daAula.some((a) => a.aula.id === al.aulaId) && vigenteEm({ vigenteDesde: al.de, vigenteAte: al.ate }, l.data))
        .sort((a, b) => a.codigo.localeCompare(b.codigo))
      const alocada = alocadas[0]
      liberadasPor.set(l.id, alocadas.map((al) => al.salaId))
      salaLiberada = alocada ? { id: alocada.salaId, codigo: alocada.codigo } : null
    }
    const turnoId = l.turnoId ?? daOcorrencia[0]?.turnoId ?? t.turnoId
    return {
      id: l.id,
      tipo: l.tipo,
      situacao: l.situacao,
      motivo: l.motivo,
      data: l.data,
      turma: { id: t.id, nome: t.nome },
      turno: { id: turnoId, nome: turnos.find((x) => x.id === turnoId)!.nome },
      disciplina: l.disciplinaTurmaId ? disciplinas.find((d) => d.id === l.disciplinaTurmaId)!.nome : null,
      faixas: daOcorrencia,
      salaLiberada,
      salaDestino: salas.find((s) => s.id === l.salaDestinoId) ?? null,
      dataDestino: l.dataDestino,
      faixasDestino: faixasDe(destinos, l.id),
      semOcorrencia: l.situacao === "ativa" && semOcorrencia,
      registrada: { em: emIso(l.registradaEm)!, por: nomeDe(l.registradaPor) },
      desfeita: l.desfeitaEm ? { em: emIso(l.desfeitaEm)!, por: nomeDe(l.desfeitaPor!) } : null,
      podeDesfazer: l.situacao === "ativa" && l.data >= dia && (l.dataDestino === null || l.dataDestino >= dia),
    }
  })

  const busca = filtros.busca ? chaveDoNome(filtros.busca) : null
  return lidas.filter(
    (ev) =>
      (!filtros.turmaId || ev.turma.id === filtros.turmaId) &&
      (!filtros.salaId || liberadasPor.get(ev.id)?.includes(filtros.salaId) || ev.salaDestino?.id === filtros.salaId) &&
      (!busca || chaveDoNome(`${ev.turma.nome} ${ev.motivo}`).includes(busca)),
  )
}

/** As eventualidades ativas de hoje em diante que já não correspondem a uma ocorrência (RF122, RN57). */
export async function eventualidadesSemOcorrencia(db: Executor, semestreId: number) {
  const ativas = await lerEventualidades(db, { semestreId, situacao: "ativa", aPartirDe: hoje() })
  return ativas.filter((e) => e.semOcorrencia)
}
