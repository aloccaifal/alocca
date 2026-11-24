/**
 * Grade da sala e uso e aproveitamento das salas (UC28, UC32; RF010, RF068,
 * RF073; RN26, RN32, RN33, RN37, RN38).
 *
 * A grade é a semana típica do semestre: as aulas com a sala que vale na data
 * pedida (RN23) e os usos fixos, sem reservas nem eventualidades, que são da
 * agenda de cada data. A taxa de uso e o aproveitamento saem dela, como no
 * protótipo: faixas com aula ou uso fixo sobre as faixas da semana (RN37) e,
 * nas aulas com sala, o menor entre a quantidade de alunos e a capacidade sobre
 * a capacidade (RN38). Aula de quantidade desconhecida fica fora da conta (RN17).
 */
import { aulasForaDaSala, type Executor, quantidadeConsideradaDasAulas, schema } from "@aloca/database"
import { disponibilidade as c } from "@aloca/contracts"
import { and, asc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm"

import { NaoEncontrado } from "../errors"
import { consulta } from "../operation"
import { lerTurmas } from "../allocation/classes-read"
import { lerSemestre, type Semestre } from "../allocation/periods"
import { dataNoSemestre, faixaResumida, lerFaixas, salaDaAgenda, type SalaComSituacao, salasDaAgenda, turnosDasFaixas } from "./common"

export interface Grade {
  dias: number[]
  faixas: c.FaixaResumida[]
  celulas: Map<number, c.CelulaDaGrade[]>
  /** A quantidade de alunos considerada de cada aula (RN15). */
  quantidades: Map<number, number | null>
}

/** A semana típica das salas no semestre, na data `naData`. */
export async function gradesDasSalas(db: Executor, semestre: Semestre, naData: string, salaIds: number[]): Promise<Grade> {
  const faixas = (await lerFaixas(db, { semestreId: semestre.id })).map(faixaResumida)
  const { aula, aulaFaixa, disciplinaTurma, disciplina, turma } = schema
  const aulas = await db
    .select({
      aulaId: aula.id,
      dia: aula.diaSemana,
      faixaId: aulaFaixa.faixaHorarioId,
      disciplina: disciplina.nome,
      turma: { id: turma.id, nome: turma.nome, turnoId: turma.turnoId },
    })
    .from(aula)
    .innerJoin(aulaFaixa, eq(aulaFaixa.aulaId, aula.id))
    .innerJoin(disciplinaTurma, eq(disciplinaTurma.id, aula.disciplinaTurmaId))
    .innerJoin(disciplina, eq(disciplina.id, disciplinaTurma.disciplinaId))
    .innerJoin(turma, eq(turma.id, disciplinaTurma.turmaId))
    .where(and(eq(turma.semestreId, semestre.id), lte(aula.vigenteDesde, naData), or(isNull(aula.vigenteAte), gte(aula.vigenteAte, naData))))
  const aulaIds = [...new Set(aulas.map((a) => a.aulaId))]
  const { alocacao, usoFixo, turmaSalaReferencia: v } = schema
  const [alocacoes, fora, quantidades, fixos, referencias] = await Promise.all([
    aulaIds.length
      ? db
          .select({ aulaId: alocacao.aulaId, salaId: alocacao.salaId, codigo: schema.sala.codigo, origem: alocacao.origem })
          .from(alocacao)
          .innerJoin(schema.sala, eq(schema.sala.id, alocacao.salaId))
          .where(and(inArray(alocacao.aulaId, aulaIds), lte(alocacao.vigenteDesde, naData), or(isNull(alocacao.vigenteAte), gte(alocacao.vigenteAte, naData))))
      : Promise.resolve([]),
    aulaIds.length ? aulasForaDaSala(db, aulaIds) : Promise.resolve([]),
    aulaIds.length ? quantidadeConsideradaDasAulas(db, aulaIds) : Promise.resolve([]),
    salaIds.length
      ? db.select().from(usoFixo).where(and(eq(usoFixo.semestreId, semestre.id), inArray(usoFixo.salaId, salaIds)))
      : Promise.resolve([]),
    salaIds.length
      ? db
          .select({ salaId: v.salaId, turma: { id: turma.id, nome: turma.nome, turnoId: turma.turnoId } })
          .from(v)
          .innerJoin(turma, eq(turma.id, v.turmaId))
          .where(
            and(eq(turma.semestreId, semestre.id), inArray(v.salaId, salaIds), lte(v.vigenteDesde, naData), or(isNull(v.vigenteAte), gte(v.vigenteAte, naData))),
          )
      : Promise.resolve([]),
  ])
  const dias = [1, 2, 3, 4, 5, ...(aulas.some((a) => a.dia === 6) ? [6] : [])]

  const celulas = new Map<number, c.CelulaDaGrade[]>()
  for (const salaId of salaIds) {
    const daSala: c.CelulaDaGrade[] = []
    for (const dia of dias) {
      for (const faixa of faixas) {
        const usos: c.UsoNaGrade[] = []
        for (const a of aulas.filter((x) => x.dia === dia && x.faixaId === faixa.id)) {
          const naSala = alocacoes.find((al) => al.aulaId === a.aulaId && al.salaId === salaId)
          if (naSala) usos.push({ tipo: "aula", aulaId: a.aulaId, turma: { id: a.turma.id, nome: a.turma.nome }, disciplina: a.disciplina, origem: naSala.origem })
        }
        const fixo = fixos.find((f) => f.salaId === salaId && f.turnoId === faixa.turnoId)
        if (fixo) usos.push({ tipo: "uso_fixo", usoFixoId: fixo.id, atividade: fixo.atividade })

        // A turma da sala de referência sem aula nesta faixa, ou com aula fora da sala (RN32).
        const livrePor: c.LiberacaoNaGrade[] = []
        for (const { turma: t } of referencias.filter((r) => r.salaId === salaId && r.turma.turnoId === faixa.turnoId)) {
          const daTurma = aulas.filter((x) => x.turma.id === t.id && x.dia === dia && x.faixaId === faixa.id)
          if (daTurma.length === 0) livrePor.push({ tipo: "aula_vaga", turma: { id: t.id, nome: t.nome } })
          for (const a of daTurma) {
            const salas = alocacoes.filter((al) => al.aulaId === a.aulaId)
            if (salas.some((s) => s.salaId === salaId)) continue
            livrePor.push({
              tipo: "turma_fora_da_sala",
              turma: { id: t.id, nome: t.nome },
              disciplina: a.disciplina,
              motivo: fora.find((f) => f.aulaId === a.aulaId)?.motivo ?? (salas.length ? "outra_sala" : "sem_sala"),
              sala: salas[0]?.codigo ?? null,
            })
          }
        }
        daSala.push({ dia, faixaId: faixa.id, usos, livrePor })
      }
    }
    celulas.set(salaId, daSala)
  }
  return { dias, faixas, celulas, quantidades: new Map(quantidades.map((q) => [q.aulaId, q.quantidadeConsiderada])) }
}

/** As somas da taxa de uso (RN37) e do aproveitamento (RN38) de uma sala na semana típica. */
function somasDaSala(grade: Grade, salaId: number, capacidade: number | null) {
  const celulas = grade.celulas.get(salaId) ?? []
  let alunos = 0
  let cadeiras = 0
  for (const celula of celulas) {
    for (const uso of celula.usos) {
      if (uso.tipo !== "aula" || !capacidade) continue
      const quantidade = grade.quantidades.get(uso.aulaId) ?? null
      if (quantidade === null) continue
      alunos += Math.min(quantidade, capacidade)
      cadeiras += capacidade
    }
  }
  return { comUso: celulas.filter((x) => x.usos.length > 0).length, alunos, cadeiras }
}

function indicadores(grade: Grade, somas: ReturnType<typeof somasDaSala>): c.IndicadoresDaSala {
  const faixasDaSemana = grade.dias.length * grade.faixas.length
  return {
    faixasComUso: somas.comUso,
    faixasDaSemana,
    taxaDeUso: faixasDaSemana ? somas.comUso / faixasDaSemana : 0,
    aproveitamento: somas.cadeiras ? somas.alunos / somas.cadeiras : null,
  }
}

/** A semana típica da sala no semestre, com os indicadores (RF068). */
export const gradeDaSala = consulta({
  area: "disponibilidade_e_reservas",
  entrada: c.gradeDaSala,
  async executar(ctx, { salaId, semestreId, naData }): Promise<c.GradeDaSala> {
    const semestre = await lerSemestre(ctx.db, semestreId)
    const dia = dataNoSemestre(semestre, naData)
    const [sala] = await salasDaAgenda(ctx.db, { ids: [salaId] })
    if (!sala) throw new NaoEncontrado("Sala não encontrada. Atualize a tela e tente de novo.")
    const grade = await gradesDasSalas(ctx.db, semestre, dia, [salaId])

    const { usoFixo, destinacao, curso, indisponibilidadeSala: ind } = schema
    const [fixos, destinacoes, indisponibilidades] = await Promise.all([
      ctx.db.select().from(usoFixo).where(and(eq(usoFixo.semestreId, semestre.id), eq(usoFixo.salaId, salaId))),
      ctx.db
        .select({ turnoId: destinacao.turnoId, curso: { id: curso.id, sigla: curso.sigla, nome: curso.nome } })
        .from(destinacao)
        .innerJoin(curso, eq(curso.id, destinacao.cursoId))
        .where(and(eq(destinacao.semestreId, semestre.id), eq(destinacao.salaId, salaId))),
      ctx.db
        .select({ id: ind.id, de: ind.de, ate: ind.ate, motivo: ind.motivo })
        .from(ind)
        .where(and(eq(ind.salaId, salaId), lte(ind.de, semestre.fim), gte(ind.ate, semestre.inicio)))
        .orderBy(asc(ind.de)),
    ])
    return {
      sala: { ...salaDaAgenda(sala), andar: sala.andar, situacao: sala.desativada ? "desativada" : "ativa", indisponibilidades },
      semestre: { id: semestre.id, codigo: semestre.codigo },
      naData: dia,
      dias: grade.dias,
      turnos: turnosDasFaixas(grade.faixas).map((t) => ({
        ...t,
        usoFixo: fixos.find((f) => f.turnoId === t.id)?.atividade ?? null,
        destinacao: destinacoes.find((d) => d.turnoId === t.id)?.curso ?? null,
      })),
      celulas: grade.celulas.get(salaId)!,
      indicadores: indicadores(grade, somasDaSala(grade, salaId, sala.capacidade)),
    }
  },
})

/** Uso e aproveitamento da capacidade das salas ativas no semestre (RF073). */
export const usoDasSalas = consulta({
  area: "disponibilidade_e_reservas",
  entrada: c.usoDasSalas,
  async executar(ctx, { semestreId, tipo, blocoId, naData }): Promise<c.UsoDasSalas> {
    const semestre = await lerSemestre(ctx.db, semestreId)
    const dia = dataNoSemestre(semestre, naData)
    const ativas = (await salasDaAgenda(ctx.db)).filter((s) => !s.desativada)
    const grade = await gradesDasSalas(ctx.db, semestre, dia, ativas.map((s) => s.id))
    const somas = new Map(ativas.map((s) => [s.id, somasDaSala(grade, s.id, s.capacidade)]))

    // O aproveitamento é do semestre, com todas as salas ativas (RN38); a lista segue os filtros.
    const alunos = [...somas.values()].reduce((t, s) => t + s.alunos, 0)
    const cadeiras = [...somas.values()].reduce((t, s) => t + s.cadeiras, 0)
    const daLista = (s: SalaComSituacao) => (!tipo || s.tipo === tipo) && (!blocoId || s.bloco.id === blocoId)
    const salas = ativas
      .filter(daLista)
      .map((s) => ({ sala: salaDaAgenda(s), indicadores: indicadores(grade, somas.get(s.id)!) }))
      .sort((a, b) => b.indicadores.taxaDeUso - a.indicadores.taxaDeUso || a.sala.codigo.localeCompare(b.sala.codigo))

    const [turmas, [config]] = await Promise.all([lerTurmas(ctx.db, { semestreId }), ctx.db.select().from(schema.configuracao)])
    return {
      semestre: { id: semestre.id, codigo: semestre.codigo },
      naData: dia,
      dias: grade.dias,
      faixasDaSemana: grade.dias.length * grade.faixas.length,
      salas,
      taxaDeUsoMedia: salas.length ? salas.reduce((t, s) => t + s.indicadores.taxaDeUso, 0) / salas.length : null,
      aproveitamento: cadeiras ? alunos / cadeiras : null,
      turmasAcimaDaCapacidade: turmas.filter((t) => t.situacao === "acima_da_capacidade").length,
      turmasComSobra: turmas
        .filter((t) => t.situacao === "sobra_de_cadeiras" && t.salaReferencia?.capacidade)
        .map((t) => ({
          turma: { id: t.id, nome: t.nome },
          quantidade: t.quantidadeConsiderada!,
          sala: { codigo: t.salaReferencia!.codigo, capacidade: t.salaReferencia!.capacidade! },
        })),
      limiteSobraCadeiras: config?.limiteSobraCadeiras ?? 0.5,
    }
  },
})
