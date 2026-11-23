/**
 * Leitura das turmas, das disciplinas e das aulas, com a sala de cada aula.
 */
import {
  aulasForaDaSala,
  capacidadeDasSalas,
  type Executor,
  quantidadeConsideradaDasTurmas,
  schema,
} from "@aloca/database"
import type { alocacao as c } from "@aloca/contracts"
import { and, asc, desc, eq, inArray } from "drizzle-orm"

import { emIso, hoje, porNome } from "../common"
import { NaoEncontrado } from "../errors"
import { diaDeReferencia } from "./periods"

type LinhaDaAula = typeof schema.aula.$inferSelect

/** As aulas com faixas, a sala do dia de referência e o motivo de ficarem fora da sala. */
export async function lerAulas(db: Executor, aulas: LinhaDaAula[], fimDoSemestre: string): Promise<Map<number, c.AulaDaTurma>> {
  const resultado = new Map<number, c.AulaDaTurma>()
  if (aulas.length === 0) return resultado
  const ids = aulas.map((a) => a.id)
  const { aulaFaixa, faixaHorario, turno, alocacao, sala } = schema
  const [faixas, alocacoes, fora] = await Promise.all([
    db
      .select({
        aulaId: aulaFaixa.aulaId,
        id: faixaHorario.id,
        ordem: faixaHorario.ordem,
        turno: turno.nome,
        turnoOrdem: turno.ordem,
        inicio: faixaHorario.inicio,
        fim: faixaHorario.fim,
      })
      .from(aulaFaixa)
      .innerJoin(faixaHorario, eq(faixaHorario.id, aulaFaixa.faixaHorarioId))
      .innerJoin(turno, eq(turno.id, faixaHorario.turnoId))
      .where(inArray(aulaFaixa.aulaId, ids)),
    db
      .select({
        aulaId: alocacao.aulaId,
        salaId: sala.id,
        codigo: sala.codigo,
        origem: alocacao.origem,
        vigenteDesde: alocacao.vigenteDesde,
        vigenteAte: alocacao.vigenteAte,
      })
      .from(alocacao)
      .innerJoin(sala, eq(sala.id, alocacao.salaId))
      .where(inArray(alocacao.aulaId, ids)),
    aulasForaDaSala(db, ids),
  ])

  for (const aula of aulas) {
    const dia = diaDeReferencia(aula.vigenteDesde, aula.vigenteAte, fimDoSemestre)
    const sala = alocacoes.find(
      (al) => al.aulaId === aula.id && al.vigenteDesde <= dia && (al.vigenteAte === null || al.vigenteAte >= dia),
    )
    resultado.set(aula.id, {
      id: aula.id,
      diaSemana: aula.diaSemana,
      faixas: faixas
        .filter((f) => f.aulaId === aula.id)
        .sort((a, b) => a.turnoOrdem - b.turnoOrdem || a.ordem - b.ordem)
        .map((f) => ({ id: f.id, ordem: f.ordem, turno: f.turno, inicio: f.inicio.slice(0, 5), fim: f.fim.slice(0, 5) })),
      laboratorioNoHorario: aula.laboratorioNoHorario,
      foraDaSala: fora.find((f) => f.aulaId === aula.id)?.motivo ?? null,
      sala: sala ? { id: sala.salaId, codigo: sala.codigo, origem: sala.origem } : null,
      vigenteDesde: aula.vigenteDesde,
      vigenteAte: aula.vigenteAte,
    })
  }
  return resultado
}

/** Hoje, dentro das datas do semestre: o dia em que se olha a grade da turma. */
function diaDoSemestre(semestre: { inicio: string; fim: string }) {
  const dia = hoje()
  return dia < semestre.inicio ? semestre.inicio : dia > semestre.fim ? semestre.fim : dia
}

/** A aula conta se ainda vale no dia em que se olha a grade: a encerrada antes dele saiu da turma (RN56). */
function aulaAtual(aula: LinhaDaAula, dia: string) {
  return aula.vigenteAte === null || aula.vigenteAte >= dia
}

function situacao(
  salaReferencia: c.SalaResumida | null,
  quantidade: number | null,
  limiteSobra: number,
): c.SituacaoDaTurma {
  if (!salaReferencia) return "sem_sala"
  if (quantidade === null) return "sem_estimativa"
  const { capacidade } = salaReferencia
  if (capacidade !== null && quantidade > capacidade) return "acima_da_capacidade"
  if (capacidade && quantidade < limiteSobra * capacidade) return "sobra_de_cadeiras"
  return "alocada"
}

/** Turmas com curso, turno, quantidade, sala de referência e situação, em ordem de nome. */
export async function lerTurmas(db: Executor, filtros: { semestreId?: number; ids?: readonly number[] }): Promise<c.TurmaDaLista[]> {
  const { turma, curso, turno, semestre } = schema
  const linhas = await db
    .select({
      turma,
      curso: { id: curso.id, sigla: curso.sigla, nome: curso.nome },
      turno: { id: turno.id, nome: turno.nome },
      inicio: semestre.inicio,
      fim: semestre.fim,
    })
    .from(turma)
    .innerJoin(curso, eq(curso.id, turma.cursoId))
    .innerJoin(turno, eq(turno.id, turma.turnoId))
    .innerJoin(semestre, eq(semestre.id, turma.semestreId))
    .where(
      and(
        filtros.semestreId ? eq(turma.semestreId, filtros.semestreId) : undefined,
        filtros.ids ? inArray(turma.id, [...filtros.ids]) : undefined,
      ),
    )
  if (linhas.length === 0) return []

  const turmaIds = linhas.map((l) => l.turma.id)
  const salaIds = [...new Set(linhas.flatMap((l) => (l.turma.salaReferenciaId ? [l.turma.salaReferenciaId] : [])))]
  const [quantidades, capacidades, salas, [config], aulas] = await Promise.all([
    quantidadeConsideradaDasTurmas(db, turmaIds),
    salaIds.length ? capacidadeDasSalas(db, salaIds) : Promise.resolve([]),
    salaIds.length
      ? db.select({ id: schema.sala.id, codigo: schema.sala.codigo }).from(schema.sala).where(inArray(schema.sala.id, salaIds))
      : Promise.resolve([]),
    db.select().from(schema.configuracao),
    db
      .select({ aula: schema.aula, turmaId: schema.disciplinaTurma.turmaId })
      .from(schema.aula)
      .innerJoin(schema.disciplinaTurma, eq(schema.disciplinaTurma.id, schema.aula.disciplinaTurmaId))
      .where(inArray(schema.disciplinaTurma.turmaId, turmaIds)),
  ])
  const fimDe = new Map(linhas.map((l) => [l.turma.id, l.fim]))
  const diaDe = new Map(linhas.map((l) => [l.turma.id, diaDoSemestre(l)]))
  const lidas = await lerAulasPorSemestre(db, aulas, fimDe)
  const limiteSobra = config?.limiteSobraCadeiras ?? 0.5

  return linhas
    .map(({ turma: t, curso: cursoDaTurma, turno: turnoDaTurma }) => {
      const sala = salas.find((s) => s.id === t.salaReferenciaId)
      const salaReferencia = sala
        ? { id: sala.id, codigo: sala.codigo, capacidade: capacidades.find((cap) => cap.salaId === sala.id)?.capacidade ?? null }
        : null
      const quantidade = quantidades.find((q) => q.turmaId === t.id)?.quantidadeConsiderada ?? null
      const semSala = aulas.filter((a) => {
        if (a.turmaId !== t.id) return false
        const lida = lidas.get(a.aula.id)
        return lida && aulaAtual(a.aula, diaDe.get(t.id)!) && !lida.foraDaSala && !lida.sala
      }).length
      return {
        id: t.id,
        nome: t.nome,
        curso: cursoDaTurma,
        turno: turnoDaTurma,
        origemCadastro: t.origemCadastro,
        deIngresso: t.deIngresso,
        reoferta: t.reoferta,
        estimativaAlunos: t.estimativaAlunos,
        quantidadeConsiderada: quantidade,
        salaReferencia,
        situacao: situacao(salaReferencia, quantidade, limiteSobra),
        aulasSemSala: semSala,
      }
    })
    .sort(porNome((t) => t.nome))
}

async function lerAulasPorSemestre(
  db: Executor,
  aulas: { aula: LinhaDaAula; turmaId: number }[],
  fimDe: Map<number, string>,
) {
  const lidas = new Map<number, c.AulaDaTurma>()
  for (const fim of new Set(fimDe.values())) {
    const doSemestre = aulas.filter((a) => fimDe.get(a.turmaId) === fim).map((a) => a.aula)
    for (const [id, aula] of await lerAulas(db, doSemestre, fim)) lidas.set(id, aula)
  }
  return lidas
}

/** Quando a estimativa de alunos mudou pela última vez, pelo histórico (RF031). */
async function estimativaAlteradaEm(db: Executor, turmaId: number): Promise<string | null> {
  const registros = await db
    .select({ em: schema.registroHistorico.em, antes: schema.registroHistorico.antes, depois: schema.registroHistorico.depois })
    .from(schema.registroHistorico)
    .where(and(eq(schema.registroHistorico.entidade, "turma"), eq(schema.registroHistorico.registroId, String(turmaId))))
    .orderBy(desc(schema.registroHistorico.id))
  const mudou = registros.find((r) => r.depois && r.depois.estimativa_alunos !== (r.antes?.estimativa_alunos ?? null))
  return mudou ? emIso(mudou.em) : null
}

/** A turma com as disciplinas, as aulas que valem hoje ou depois e a turma de origem. */
export async function lerTurmaDetalhada(db: Executor, id: number): Promise<c.TurmaDetalhada> {
  const [turma] = await lerTurmas(db, { ids: [id] })
  if (!turma) throw new NaoEncontrado("Turma não encontrada. Atualize a tela e tente de novo.")
  const [linha] = await db
    .select({
      turma: schema.turma,
      semestre: { id: schema.semestre.id, codigo: schema.semestre.codigo, inicio: schema.semestre.inicio, fim: schema.semestre.fim },
    })
    .from(schema.turma)
    .innerJoin(schema.semestre, eq(schema.semestre.id, schema.turma.semestreId))
    .where(eq(schema.turma.id, id))

  const { disciplinaTurma, disciplina, disciplinaTurmaDocente, docente } = schema
  const disciplinas = await db
    .select({ id: disciplinaTurma.id, quantidadeAlunos: disciplinaTurma.quantidadeAlunos, disciplina: { id: disciplina.id, nome: disciplina.nome } })
    .from(disciplinaTurma)
    .innerJoin(disciplina, eq(disciplina.id, disciplinaTurma.disciplinaId))
    .where(eq(disciplinaTurma.turmaId, id))
  const dtIds = disciplinas.map((d) => d.id)
  const [docentes, aulas] = dtIds.length
    ? await Promise.all([
        db
          .select({ dtId: disciplinaTurmaDocente.disciplinaTurmaId, nome: docente.nome })
          .from(disciplinaTurmaDocente)
          .innerJoin(docente, eq(docente.id, disciplinaTurmaDocente.docenteId))
          .where(inArray(disciplinaTurmaDocente.disciplinaTurmaId, dtIds)),
        db.select().from(schema.aula).where(inArray(schema.aula.disciplinaTurmaId, dtIds)).orderBy(asc(schema.aula.diaSemana)),
      ])
    : [[], []]
  const lidas = await lerAulas(db, aulas, linha.semestre.fim)

  let turmaOrigem: c.TurmaDetalhada["turmaOrigem"] = null
  if (linha.turma.turmaOrigemId) {
    const [origem] = await db
      .select({ id: schema.turma.id, nome: schema.turma.nome, semestre: schema.semestre.codigo, sala: schema.sala.codigo })
      .from(schema.turma)
      .innerJoin(schema.semestre, eq(schema.semestre.id, schema.turma.semestreId))
      .leftJoin(schema.sala, eq(schema.sala.id, schema.turma.salaReferenciaId))
      .where(eq(schema.turma.id, linha.turma.turmaOrigemId))
    if (origem) turmaOrigem = { id: origem.id, nome: origem.nome, semestre: origem.semestre, salaReferencia: origem.sala }
  }

  return {
    ...turma,
    semestre: { id: linha.semestre.id, codigo: linha.semestre.codigo },
    vagasOfertadas: linha.turma.vagasOfertadas,
    turmaOrigem,
    aprovadosTurmaOrigem: linha.turma.aprovadosTurmaOrigem,
    repetentesNoAno: linha.turma.repetentesNoAno,
    estimativaAlteradaEm: await estimativaAlteradaEm(db, id),
    disciplinas: disciplinas
      .flatMap((d) => {
        const todas = aulas.filter((a) => a.disciplinaTurmaId === d.id)
        const atuais = todas.filter((a) => aulaAtual(a, diaDoSemestre(linha.semestre)))
        // A disciplina cujas aulas acabaram antes de hoje saiu da turma (excluída no semestre de trabalho).
        if (todas.length > 0 && atuais.length === 0) return []
        return [
          {
            id: d.id,
            disciplina: d.disciplina,
            docentes: docentes.filter((x) => x.dtId === d.id).map((x) => x.nome).sort((a, b) => a.localeCompare(b)),
            quantidadeAlunos: d.quantidadeAlunos,
            aulas: atuais
              .map((a) => lidas.get(a.id)!)
              .sort((a, b) => a.diaSemana - b.diaSemana || (a.faixas[0]?.ordem ?? 0) - (b.faixas[0]?.ordem ?? 0)),
          },
        ]
      })
      .sort(porNome((d) => d.disciplina.nome)),
  }
}
