/**
 * Leitura do horário oficial para a tela: as aulas que valem no dia de referência (hoje, dentro do
 * semestre), de qualquer versão ou feitas à mão, uma linha por faixa — o formato que os stores da
 * tela usam. A versão mais recente e o histórico vêm de `versao_horario`.
 */
import { type Executor, schema } from "@aloca/database"
import { horario } from "@aloca/contracts"
import { and, asc, desc, eq, gte, isNull, lte, or } from "drizzle-orm"

import { docentesDasAulas } from "../allocation/lesson-teachers"
import { laboratoriosDaAula } from "../allocation/room-use"
import { hoje } from "../common"
import { consulta } from "../operation"
import { classCode } from "./records"

const LEVEL_LABEL: Record<string, string> = {
  tecnico_integrado: "Técnico integrado",
  subsequente: "Subsequente",
  proeja: "PROEJA",
  superior: "Superior",
}

const NUMBER_TO_DAY: Record<number, string> = { 1: "Segunda", 2: "Terça", 3: "Quarta", 4: "Quinta", 5: "Sexta", 6: "Sábado" }

const iso = (m: Date | string) => (m instanceof Date ? m.toISOString() : String(m))

async function semesterByCode(db: Executor, code: string) {
  const [s] = await db.select().from(schema.semestre).where(eq(schema.semestre.codigo, code)).limit(1)
  return s
}

export const lerHorarioOficial = consulta({
  area: "horario_oficial",
  entrada: horario.lerHorarioOficial,
  async executar(ctx, { semestre: code }): Promise<horario.HorarioDoBanco> {
    const empty: horario.HorarioDoBanco = { semester: code, versao: null, arquivo: null, importedAt: null, classes: [], lessons: [] }
    const db = ctx.db
    const semestre = await semesterByCode(db, code)
    if (!semestre) return empty
    const [version] = await db
      .select()
      .from(schema.versaoHorario)
      .where(eq(schema.versaoHorario.semestreId, semestre.id))
      .orderBy(desc(schema.versaoHorario.numero))
      .limit(1)
    // Sem versão importada ainda pode haver aula feita à mão: lê as aulas assim mesmo, com a
    // versão nula.

    const today = hoje()
    const day = today < semestre.inicio ? semestre.inicio : today > semestre.fim ? semestre.fim : today
    const { aula, aulaFaixa, curso, disciplina, disciplinaTurma, faixaHorario, turma, turno } = schema
    const rows = await db
      .select({
        aulaId: aula.id,
        nome: turma.nome,
        turno: turno.nome,
        sigla: curso.sigla,
        courseName: curso.nome,
        nivel: curso.nivel,
        dia: aula.diaSemana,
        lab: aula.laboratorioNoHorario,
        faixaTurnoId: faixaHorario.turnoId,
        order: faixaHorario.ordem,
        inicio: faixaHorario.inicio,
        fim: faixaHorario.fim,
        disciplina: disciplina.nome,
      })
      .from(aula)
      .innerJoin(disciplinaTurma, eq(aula.disciplinaTurmaId, disciplinaTurma.id))
      .innerJoin(turma, eq(disciplinaTurma.turmaId, turma.id))
      .innerJoin(disciplina, eq(disciplinaTurma.disciplinaId, disciplina.id))
      .innerJoin(curso, eq(turma.cursoId, curso.id))
      .innerJoin(turno, eq(turma.turnoId, turno.id))
      .innerJoin(aulaFaixa, eq(aulaFaixa.aulaId, aula.id))
      .innerJoin(faixaHorario, eq(aulaFaixa.faixaHorarioId, faixaHorario.id))
      .where(
        and(
          eq(turma.semestreId, semestre.id),
          lte(aula.vigenteDesde, day),
          or(isNull(aula.vigenteAte), gte(aula.vigenteAte, day)),
        ),
      )
      .orderBy(asc(turma.nome), asc(aula.diaSemana), asc(faixaHorario.ordem))

    // Os docentes de cada aula, juntos como o PDF os escreve numa célula: na turma dividida, os do
    // grupo (RF021); nas outras, os da disciplina.
    const teachersOf = await docentesDasAulas(db, [...new Set(rows.map((r) => r.aulaId))])
    // A aula de contraturno volta no turno da faixa dela; a turma, no turno da turma (RN24).
    const shiftName = new Map((await db.select({ id: schema.turno.id, nome: schema.turno.nome }).from(schema.turno)).map((s) => [s.id, s.nome]))

    const classes = new Map<string, horario.HorarioDoBanco["classes"][number]>()
    const lessons: horario.AulaDoBanco[] = []
    for (const r of rows) {
      const codigo = classCode(r.nome)
      const nivel = LEVEL_LABEL[r.nivel] ?? r.nivel
      classes.set(`${codigo}|${r.turno}`, { codigo, turno: r.turno, courseAcronym: r.sigla, courseName: r.courseName, nivel })
      // A turma dividida (RF021) volta como o PDF a traz: uma linha por laboratório na mesma faixa.
      const labs = laboratoriosDaAula(r.lab)
      for (const lab of labs.length ? labs : [null]) {
        lessons.push({
          schoolClass: codigo,
          turno: shiftName.get(r.faixaTurnoId) ?? r.turno,
          courseAcronym: r.sigla,
          courseName: r.courseName,
          nivel,
          dia: NUMBER_TO_DAY[r.dia] ?? "Segunda",
          order: r.order,
          inicio: String(r.inicio).slice(0, 5),
          fim: String(r.fim).slice(0, 5),
          disciplina: r.disciplina,
          docente: teachersOf.get(r.aulaId)?.join(" / ") || null,
          lab,
        })
      }
    }
    return {
      semester: code,
      versao: version?.numero ?? null,
      arquivo: version?.arquivo ?? null,
      importedAt: version ? iso(version.importadaEm) : null,
      classes: [...classes.values()],
      lessons,
    }
  },
})

export const listarVersoesDoHorario = consulta({
  area: "horario_oficial",
  entrada: horario.listarVersoesDoHorario,
  async executar(ctx, { semestre: code }): Promise<horario.VersaoDoHorario[]> {
    const semestre = await semesterByCode(ctx.db, code)
    if (!semestre) return []
    const rows = await ctx.db
      .select({
        versionNumber: schema.versaoHorario.numero,
        arquivo: schema.versaoHorario.arquivo,
        formato: schema.versaoHorario.formato,
        em: schema.versaoHorario.importadaEm,
        por: schema.usuario.nome,
      })
      .from(schema.versaoHorario)
      .innerJoin(schema.usuario, eq(schema.versaoHorario.importadaPor, schema.usuario.id))
      .where(eq(schema.versaoHorario.semestreId, semestre.id))
      .orderBy(desc(schema.versaoHorario.numero))
    return rows.map((r) => ({ ...r, em: iso(r.em) }))
  },
})
