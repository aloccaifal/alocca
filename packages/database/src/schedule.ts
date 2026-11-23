import { and, eq, inArray, sql } from "drizzle-orm"

import {
  aula,
  aulaFaixa,
  usuario,
  curso,
  disciplina,
  disciplinaTurma,
  disciplinaTurmaDocente,
  docente,
  faixaHorario,
  semestre,
  turma,
  turno,
  versaoHorario,
} from "./schema"
import type { Executor, Transacao } from "./types"
import { comAutor } from "./transaction"

/**
 * Escrita e leitura do horário oficial importado. O banco é normalizado: a aula não guarda disciplina
 * nem docente — ela aponta para `disciplina_turma`, que liga turma e disciplina, e os docentes vêm por
 * `disciplina_turma_docente`. Importar o PDF é preencher essa cadeia inteira numa transação: metade da
 * importação gravada é pior que nenhuma.
 */

const DAY_TO_NUMBER: Record<string, number> = {
  Segunda: 1,
  Terça: 2,
  Quarta: 3,
  Quinta: 4,
  Sexta: 5,
  Sábado: 6,
}

const REGISTRY_LEVEL: Record<string, "tecnico_integrado" | "subsequente" | "proeja" | "superior"> = {
  "Técnico integrado": "tecnico_integrado",
  Subsequente: "subsequente",
  PROEJA: "proeja",
  Superior: "superior",
}

export type ImportedLesson = {
  /** Código da turma como o PDF escreve, sem turno ("211C"). */
  schoolClass: string
  turno: string
  courseAcronym: string
  courseName: string
  nivel: string
  dia: string
  /** Ordem da faixa dentro do turno (1..8). */
  order: number
  inicio: string
  fim: string
  disciplina: string
  docente: string | null
  lab: string | null
}

export type ScheduleImport = {
  semesterCode: string
  semesterStart: string
  semesterEnd: string
  arquivo: string
  formato: "pdf" | "planilha"
  lessons: ImportedLesson[]
}

export type ImportResult = { versao: number; classes: number; lessons: number }

/**
 * `turma.nome` é único no semestre (`turma_nome_no_semestre`), mas o PDF usa o mesmo código para o
 * Manhã e para a Tarde. O nome carrega os dois e a leitura desfaz. É o único lugar onde essa regra
 * mora: trocar o formato é trocar esta função e a que desfaz, nada mais.
 */
export function className(code: string, shiftName: string): string {
  return `${code} ${shiftName}`
}

function classCode(name: string): string {
  return name.replace(/ (Manhã|Tarde|Noite)$/, "")
}

/** `tx.execute` do node-postgres devolve `{ rows }`; aqui sai sempre o array de linhas. */
async function runQuery<T>(tx: Transacao, query: Parameters<Transacao["execute"]>[0]): Promise<T[]> {
  const result = (await tx.execute(query)) as unknown as { rows?: T[] } | T[]
  return Array.isArray(result) ? result : (result.rows ?? [])
}

/**
 * Espelho em JS de `chave_texto(text)` no Postgres (minúsculo, sem acento, espaço colapsado). Serve só
 * para casar no JS o que o Postgres casou no insert; quem decide igualdade no banco é a função SQL.
 */
function textKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[áàâãä]/g, "a")
    .replace(/[éèêë]/g, "e")
    .replace(/[íìîï]/g, "i")
    .replace(/[óòôõö]/g, "o")
    .replace(/[úùûü]/g, "u")
    .replace(/ç/g, "c")
    .replace(/ñ/g, "n")
    .replace(/\s+/g, " ")
}

async function ensureSemester(tx: Transacao, data: ScheduleImport) {
  const existing = await tx.select().from(semestre).where(eq(semestre.codigo, data.semesterCode)).limit(1)
  if (existing[0]) return existing[0]
  // Só um semestre pode estar "de trabalho" (índice único parcial); se já tem, este entra em preparação.
  const hasWork = await tx.select({ id: semestre.id }).from(semestre).where(eq(semestre.situacao, "de_trabalho")).limit(1)
  const [inserted] = await tx
    .insert(semestre)
    .values({
      codigo: data.semesterCode,
      inicio: data.semesterStart,
      fim: data.semesterEnd,
      situacao: hasWork[0] ? "em_preparacao" : "de_trabalho",
    })
    .returning()
  return inserted
}

async function ensureCourses(tx: Transacao, data: ScheduleImport): Promise<Map<string, number>> {
  const requests = new Map<string, { nome: string; nivel: string }>()
  for (const a of data.lessons) requests.set(a.courseAcronym, { nome: a.courseName, nivel: a.nivel })
  if (!requests.size) return new Map()
  const acronyms = [...requests.keys()]
  const existing = await tx.select({ sigla: curso.sigla }).from(curso).where(inArray(curso.sigla, acronyms))
  const alreadyHas = new Set(existing.map((c) => c.sigla))
  const missing = acronyms.filter((s) => !alreadyHas.has(s))
  if (missing.length) {
    await tx.insert(curso).values(
      missing.map((acronym) => ({
        sigla: acronym,
        nome: requests.get(acronym)!.nome,
        nivel: REGISTRY_LEVEL[requests.get(acronym)!.nivel] ?? "tecnico_integrado",
        situacao: "ativo" as const,
      })),
    )
  }
  const all = await tx.select({ sigla: curso.sigla, id: curso.id }).from(curso).where(inArray(curso.sigla, acronyms))
  return new Map(all.map((c) => [c.sigla, c.id]))
}

async function ensureClasses(
  tx: Transacao,
  semesterId: number,
  courses: Map<string, number>,
  shifts: Map<string, number>,
  data: ScheduleImport,
): Promise<Map<string, number>> {
  const requested = new Map<string, { nome: string; courseId: number; shiftId: number }>()
  for (const a of data.lessons) {
    const courseId = courses.get(a.courseAcronym)
    const shiftId = shifts.get(a.turno)
    if (courseId === undefined || shiftId === undefined) continue
    requested.set(`${a.schoolClass}|${a.turno}`, { nome: className(a.schoolClass, a.turno), courseId, shiftId })
  }
  if (!requested.size) return new Map()

  const unique = new Map<string, { nome: string; courseId: number; shiftId: number }>()
  for (const t of requested.values()) unique.set(t.nome.toLowerCase(), t)
  const names = [...unique.keys()]
  const existing = await tx
    .select({ id: turma.id, nome: turma.nome })
    .from(turma)
    .where(and(eq(turma.semestreId, semesterId), inArray(sql`lower(${turma.nome})`, names)))
  const byName = new Map(existing.map((t) => [t.nome.toLowerCase(), t.id]))
  const missing = names.filter((n) => !byName.has(n))
  if (missing.length) {
    await tx.insert(turma).values(
      missing.map((n) => {
        const t = unique.get(n)!
        return {
          semestreId: semesterId,
          cursoId: t.courseId,
          turnoId: t.shiftId,
          nome: t.nome,
          origemCadastro: "horario_oficial" as const,
          deIngresso: false,
          reoferta: false,
        }
      }),
    )
    const inserted = await tx
      .select({ id: turma.id, nome: turma.nome })
      .from(turma)
      .where(and(eq(turma.semestreId, semesterId), inArray(sql`lower(${turma.nome})`, missing)))
    for (const t of inserted) byName.set(t.nome.toLowerCase(), t.id)
  }
  const output = new Map<string, number>()
  for (const [key, t] of requested) {
    const id = byName.get(t.nome.toLowerCase())
    if (id !== undefined) output.set(key, id)
  }
  return output
}

/** `disciplina` tem índice único em `(curso_id, chave_texto(nome))`: quem casa é o Postgres, não o JS. */
async function ensureSubjects(
  tx: Transacao,
  courses: Map<string, number>,
  data: ScheduleImport,
): Promise<Map<string, number>> {
  const requested = new Map<string, { courseId: number; nome: string }>()
  for (const a of data.lessons) {
    const courseId = courses.get(a.courseAcronym)
    if (courseId === undefined) continue
    requested.set(`${a.courseAcronym}|${a.disciplina}`, { courseId, nome: a.disciplina })
  }
  if (!requested.size) return new Map()

  const byCourse = new Map<number, Set<string>>()
  for (const t of requested.values()) byCourse.set(t.courseId, new Set([...(byCourse.get(t.courseId) ?? []), t.nome]))

  const byKey = new Map<string, number>()
  for (const [courseId, names] of byCourse) {
    const rows = await runQuery<{ id: number; nome: string }>(
      tx,
      sql`select id, nome from disciplina where curso_id = ${courseId} and chave_texto(nome) in (${sql.join(
        [...names].map((n) => sql`chave_texto(${n})`),
        sql`,`,
      )})`,
    )
    for (const r of rows) byKey.set(`${courseId}|${textKey(r.nome)}`, r.id)
  }
  const candidates = [
    ...new Map(
      [...requested.values()].map((t) => [`${t.courseId}|${textKey(t.nome)}`, t] as const),
    ).values(),
  ]
  const missing = candidates.filter((t) => !byKey.has(`${t.courseId}|${textKey(t.nome)}`))
  if (missing.length) {
    // onConflictDoNothing: se a nossa normalização divergir da do banco, a constraint decide, e a
    // reconsulta abaixo recupera o id que já existia em vez de estourar a importação inteira.
    await tx
      .insert(disciplina)
      .values(missing.map((t) => ({ cursoId: t.courseId, nome: t.nome })))
      .onConflictDoNothing()
    for (const t of missing) {
      const rescue = await runQuery<{ id: number }>(
        tx,
        sql`select id from disciplina where curso_id = ${t.courseId} and chave_texto(nome) = chave_texto(${t.nome}) limit 1`,
      )
      const id = rescue[0]?.id
      if (id !== undefined) byKey.set(`${t.courseId}|${textKey(t.nome)}`, id)
    }
  }
  const output = new Map<string, number>()
  for (const [key, t] of requested) {
    const id = byKey.get(`${t.courseId}|${textKey(t.nome)}`)
    if (id !== undefined) output.set(key, id)
  }
  return output
}

async function ensureTeachers(tx: Transacao, data: ScheduleImport): Promise<Map<string, number>> {
  const names = [...new Set(data.lessons.map((a) => a.docente).filter((n): n is string => !!n))]
  if (!names.length) return new Map()
  const rows = await runQuery<{ id: number; nome: string }>(
    tx,
    sql`select id, nome from docente where chave_texto(nome) in (${sql.join(
      names.map((n) => sql`chave_texto(${n})`),
      sql`,`,
    )})`,
  )
  const byKey = new Map(rows.map((r) => [textKey(r.nome), r.id]))
  const missing = [
    ...new Map(names.map((n) => [textKey(n), n] as const)).values(),
  ].filter((n) => !byKey.has(textKey(n)))
  if (missing.length) {
    await tx.insert(docente).values(missing.map((name) => ({ nome: name }))).onConflictDoNothing()
    const rescue = await runQuery<{ id: number; nome: string }>(
      tx,
      sql`select id, nome from docente where chave_texto(nome) in (${sql.join(
        missing.map((n) => sql`chave_texto(${n})`),
        sql`,`,
      )})`,
    )
    for (const r of rescue) byKey.set(textKey(r.nome), r.id)
  }
  const output = new Map<string, number>()
  for (const n of names) {
    const id = byKey.get(textKey(n))
    if (id !== undefined) output.set(n, id)
  }
  return output
}

async function ensureLinks(
  tx: Transacao,
  classes: Map<string, number>,
  subjects: Map<string, number>,
  teachers: Map<string, number>,
  data: ScheduleImport,
): Promise<Map<string, number>> {
  const pairs = new Map<string, { classId: number; subjectId: number }>()
  for (const a of data.lessons) {
    const classId = classes.get(`${a.schoolClass}|${a.turno}`)
    const subjectId = subjects.get(`${a.courseAcronym}|${a.disciplina}`)
    if (classId === undefined || subjectId === undefined) continue
    pairs.set(`${classId}|${subjectId}`, { classId, subjectId })
  }
  if (!pairs.size) return new Map()

  const classIds = [...new Set([...pairs.values()].map((p) => p.classId))]
  const existing = await tx
    .select({ id: disciplinaTurma.id, classId: disciplinaTurma.turmaId, subjectId: disciplinaTurma.disciplinaId })
    .from(disciplinaTurma)
    .where(inArray(disciplinaTurma.turmaId, classIds))
  const alreadyHas = new Set(existing.map((r) => `${r.classId}|${r.subjectId}`))
  const missing = [...pairs.values()].filter((p) => !alreadyHas.has(`${p.classId}|${p.subjectId}`))
  if (missing.length) {
    const inserted = await tx
      .insert(disciplinaTurma)
      .values(missing.map((p) => ({ turmaId: p.classId, disciplinaId: p.subjectId })))
      .returning({ id: disciplinaTurma.id, classId: disciplinaTurma.turmaId, subjectId: disciplinaTurma.disciplinaId })
    existing.push(...inserted)
  }
  const byPair = new Map(existing.map((r) => [`${r.classId}|${r.subjectId}`, r.id]))
  const output = new Map<string, number>()
  for (const [key, p] of pairs) {
    const id = byPair.get(`${p.classId}|${p.subjectId}`)
    if (id !== undefined) output.set(key, id)
  }

  // Docente por (turma, disciplina): o PDF repete o mesmo professor em dezenas de faixas, o vínculo é um só.
  const links = new Map<string, { classSubjectId: number; teacherId: number }>()
  for (const a of data.lessons) {
    const classId = classes.get(`${a.schoolClass}|${a.turno}`)
    const subjectId = subjects.get(`${a.courseAcronym}|${a.disciplina}`)
    const teacherId = a.docente ? teachers.get(a.docente) : undefined
    if (classId === undefined || subjectId === undefined || teacherId === undefined) continue
    const classSubjectId = byPair.get(`${classId}|${subjectId}`)
    if (classSubjectId === undefined) continue
    links.set(`${classSubjectId}|${teacherId}`, { classSubjectId, teacherId })
  }
  if (links.size) {
    const alreadyLinked = new Set(
      (
        await tx
          .select({ dt: disciplinaTurmaDocente.disciplinaTurmaId, d: disciplinaTurmaDocente.docenteId })
          .from(disciplinaTurmaDocente)
          .where(inArray(disciplinaTurmaDocente.disciplinaTurmaId, [...new Set([...links.values()].map((v) => v.classSubjectId))]))
      ).map((r) => `${r.dt}|${r.d}`),
    )
    const added = [...links.values()].filter((v) => !alreadyLinked.has(`${v.classSubjectId}|${v.teacherId}`))
    if (added.length) {
      await tx
        .insert(disciplinaTurmaDocente)
        .values(added.map((v) => ({ disciplinaTurmaId: v.classSubjectId, docenteId: v.teacherId })))
        .onConflictDoNothing()
    }
  }
  return output
}

async function ensureTimeSlots(
  tx: Transacao,
  semesterId: number,
  shifts: Map<string, number>,
  data: ScheduleImport,
): Promise<Map<string, number>> {
  const requested = new Map<string, { shiftId: number; order: number; inicio: string; fim: string }>()
  for (const a of data.lessons) {
    const shiftId = shifts.get(a.turno)
    if (shiftId === undefined) continue
    requested.set(`${a.turno}|${a.order}`, { shiftId, order: a.order, inicio: a.inicio, fim: a.fim })
  }
  if (!requested.size) return new Map()

  const existing = await tx
    .select({ id: faixaHorario.id, shiftId: faixaHorario.turnoId, order: faixaHorario.ordem })
    .from(faixaHorario)
    .where(eq(faixaHorario.semestreId, semesterId))
  const byKey = new Map(existing.map((f) => [`${f.shiftId}|${f.order}`, f.id]))
  const added = [
    ...new Map([...requested.values()].map((f) => [`${f.shiftId}|${f.order}`, f] as const)).values(),
  ].filter((f) => !byKey.has(`${f.shiftId}|${f.order}`))
  if (added.length) {
    await tx
      .insert(faixaHorario)
      .values(added.map((f) => ({ semestreId: semesterId, turnoId: f.shiftId, ordem: f.order, inicio: f.inicio, fim: f.fim })))
      .onConflictDoNothing()
    const after = await tx
      .select({ id: faixaHorario.id, shiftId: faixaHorario.turnoId, order: faixaHorario.ordem })
      .from(faixaHorario)
      .where(eq(faixaHorario.semestreId, semesterId))
    for (const f of after) byKey.set(`${f.shiftId}|${f.order}`, f.id)
  }
  const output = new Map<string, number>()
  for (const [key, f] of requested) {
    const id = byKey.get(`${f.shiftId}|${f.order}`)
    if (id !== undefined) output.set(key, id)
  }
  return output
}

/**
 * Grava uma importação do horário oficial e devolve o número da versão. Reimportar não apaga a versão
 * anterior: cada importação é uma linha nova em `versao_horario` e as aulas apontam para ela.
 */
export async function recordOfficialImport(
  de: Executor,
  userId: number,
  data: ScheduleImport,
): Promise<ImportResult> {
  if (!data.lessons.length) throw new TypeError("importação sem aula nenhuma")
  return comAutor(
    de,
    userId,
    async (tx) => {
      const semesterRow = await ensureSemester(tx, data)
      const shifts = new Map((await tx.select().from(turno)).map((t) => [t.nome, t.id]))
      const courses = await ensureCourses(tx, data)
      const classes = await ensureClasses(tx, semesterRow.id, courses, shifts, data)
      const subjects = await ensureSubjects(tx, courses, data)
      const teachers = await ensureTeachers(tx, data)
      const classSubjectLinks = await ensureLinks(tx, classes, subjects, teachers, data)
      const timeSlots = await ensureTimeSlots(tx, semesterRow.id, shifts, data)

      const [last] = await tx
        .select({ versionNumber: versaoHorario.numero })
        .from(versaoHorario)
        .where(eq(versaoHorario.semestreId, semesterRow.id))
        .orderBy(sql`${versaoHorario.numero} desc`)
        .limit(1)
      const versionNumber = (last?.versionNumber ?? 0) + 1
      const [version] = await tx
        .insert(versaoHorario)
        .values({
          semestreId: semesterRow.id,
          numero: versionNumber,
          arquivo: data.arquivo,
          formato: data.formato,
          importadaPor: userId,
        })
        .returning()

      const rows = data.lessons
        .map((a) => {
          const classId = classes.get(`${a.schoolClass}|${a.turno}`)
          const subjectId = subjects.get(`${a.courseAcronym}|${a.disciplina}`)
          const classSubjectId =
            classId !== undefined && subjectId !== undefined ? classSubjectLinks.get(`${classId}|${subjectId}`) : undefined
          const timeSlotId = timeSlots.get(`${a.turno}|${a.order}`)
          const day = DAY_TO_NUMBER[a.dia]
          if (classSubjectId === undefined || timeSlotId === undefined || day === undefined) return null
          return { a, classSubjectId, timeSlotId, dia: day }
        })
        .filter((l): l is { a: ImportedLesson; classSubjectId: number; timeSlotId: number; dia: number } => l !== null)

      const inserted = await tx
        .insert(aula)
        .values(
          rows.map((l) => ({
            disciplinaTurmaId: l.classSubjectId,
            diaSemana: l.dia,
            laboratorioNoHorario: l.a.lab,
            versaoHorarioId: version.id,
            vigenteDesde: semesterRow.inicio,
          })),
        )
        .returning({ id: aula.id, classSubjectId: aula.disciplinaTurmaId, weekday: aula.diaSemana })

      // `RETURNING` não garante ordem, então casa pela chave da linha. Duas aulas com a mesma
      // (disciplina_turma, dia) são linhas idênticas — trocar os ids entre elas não muda o estado.
      const queues = new Map<string, number[]>()
      for (const r of inserted) {
        const key = `${r.classSubjectId}|${r.weekday}`
        queues.set(key, [...(queues.get(key) ?? []), r.id])
      }
      const links = rows.map((l) => {
        const key = `${l.classSubjectId}|${l.dia}`
        const queue = queues.get(key)
        const id = queue?.shift()
        return id === undefined ? null : { lessonId: id, scheduleSlotId: l.timeSlotId }
      })

      await tx.insert(aulaFaixa).values(
        links
          .filter((l): l is { lessonId: number; scheduleSlotId: number } => l !== null)
          .map((l) => ({ aulaId: l.lessonId, faixaHorarioId: l.scheduleSlotId })),
      )

      return {
        versao: versionNumber,
        classes: new Set(data.lessons.map((a) => `${a.schoolClass}|${a.turno}`)).size,
        lessons: links.filter((l) => l !== null).length,
      }
    },
    { detalhe: `Importação do horário oficial ${data.arquivo}` },
  )
}

export type DatabaseLesson = {
  schoolClass: string
  turno: string
  courseAcronym: string
  courseName: string
  nivel: string
  dia: string
  order: number
  inicio: string
  fim: string
  disciplina: string
  docente: string | null
  lab: string | null
}

export type DatabaseSchedule = {
  semester: string
  versao: number | null
  arquivo: string | null
  importedAt: string | null
  classes: { codigo: string; turno: string; courseAcronym: string; courseName: string; nivel: string }[]
  lessons: DatabaseLesson[]
}

const LEVEL_LABEL: Record<string, string> = {
  tecnico_integrado: "Técnico integrado",
  subsequente: "Subsequente",
  proeja: "PROEJA",
  superior: "Superior",
}

const NUMBER_TO_DAY: Record<number, string> = { 1: "Segunda", 2: "Terça", 3: "Quarta", 4: "Quinta", 5: "Sexta", 6: "Sábado" }

/**
 * Lê o horário da versão mais recente do semestre. É o que a aplicação hidrata ao abrir: sem isso, o
 * que foi gravado não aparece em lugar nenhum depois de recarregar.
 */
export async function readOfficialSchedule(de: Executor, semesterCode: string): Promise<DatabaseSchedule> {
  const empty: DatabaseSchedule = {
    semester: semesterCode,
    versao: null,
    arquivo: null,
    importedAt: null,
    classes: [],
    lessons: [],
  }
  const [semesterRow] = await db(de).select().from(semestre).where(eq(semestre.codigo, semesterCode)).limit(1)
  if (!semesterRow) return empty
  const [version] = await db(de)
    .select()
    .from(versaoHorario)
    .where(eq(versaoHorario.semestreId, semesterRow.id))
    .orderBy(sql`${versaoHorario.numero} desc`)
    .limit(1)
  if (!version) return empty

  const rows = await db(de)
    .select({
      classId: turma.id,
      subjectId: disciplina.id,
      nome: turma.nome,
      turno: turno.nome,
      sigla: curso.sigla,
      courseName: curso.nome,
      nivel: curso.nivel,
      dia: aula.diaSemana,
      lab: aula.laboratorioNoHorario,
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
    .where(eq(aula.versaoHorarioId, version.id))

  const teachersByLesson = await db(de)
    .select({ classId: disciplinaTurma.turmaId, subjectId: disciplinaTurma.disciplinaId, nome: docente.nome })
    .from(disciplinaTurmaDocente)
    .innerJoin(disciplinaTurma, eq(disciplinaTurmaDocente.disciplinaTurmaId, disciplinaTurma.id))
    .innerJoin(docente, eq(disciplinaTurmaDocente.docenteId, docente.id))

  const teachersByPair = new Map<string, string>()
  for (const d of teachersByLesson) teachersByPair.set(`${d.classId}|${d.subjectId}`, d.nome)

  const classes = new Map<string, { codigo: string; turno: string; courseAcronym: string; courseName: string; nivel: string }>()
  const lessons: DatabaseLesson[] = []
  for (const l of rows) {
    const code = classCode(l.nome)
    classes.set(`${code}|${l.turno}`, {
      codigo: code,
      turno: l.turno,
      courseAcronym: l.sigla,
      courseName: l.courseName,
      nivel: LEVEL_LABEL[l.nivel] ?? l.nivel,
    })
    lessons.push({
      schoolClass: code,
      turno: l.turno,
      courseAcronym: l.sigla,
      courseName: l.courseName,
      nivel: LEVEL_LABEL[l.nivel] ?? l.nivel,
      dia: NUMBER_TO_DAY[l.dia] ?? "Segunda",
      order: l.order,
      inicio: String(l.inicio).slice(0, 5),
      fim: String(l.fim).slice(0, 5),
      disciplina: l.disciplina,
      docente: teachersByPair.get(`${l.classId}|${l.subjectId}`) ?? null,
      lab: l.lab,
    })
  }
  return {
    semester: semesterCode,
    versao: version.numero,
    arquivo: version.arquivo,
    importedAt: version.importadaEm instanceof Date ? version.importadaEm.toISOString() : String(version.importadaEm),
    classes: [...classes.values()],
    lessons: lessons,
  }
}

export type DatabaseVersion = {
  versionNumber: number
  arquivo: string
  formato: "pdf" | "planilha"
  em: string
  por: string
}

/**
 * Histórico de importações do semestre, na ordem que a tela mostra (mais nova primeiro). O histórico é
 * do banco: enquanto ele veio do fixture, a tela podia dizer "versão 1 = tal PDF" para um PDF que
 * ninguém importou, contradizendo as turmas que estavam gravadas.
 */
export async function listScheduleVersions(de: Executor, semesterCode: string): Promise<DatabaseVersion[]> {
  const [semesterRow] = await db(de).select().from(semestre).where(eq(semestre.codigo, semesterCode)).limit(1)
  if (!semesterRow) return []
  const rows = await db(de)
    .select({
      versionNumber: versaoHorario.numero,
      arquivo: versaoHorario.arquivo,
      formato: versaoHorario.formato,
      em: versaoHorario.importadaEm,
      por: usuario.nome,
    })
    .from(versaoHorario)
    .innerJoin(usuario, eq(versaoHorario.importadaPor, usuario.id))
    .where(eq(versaoHorario.semestreId, semesterRow.id))
    .orderBy(sql`${versaoHorario.numero} desc`)
  return rows.map((l) => ({
    versionNumber: l.versionNumber,
    arquivo: l.arquivo,
    formato: l.formato,
    em: l.em instanceof Date ? l.em.toISOString() : String(l.em),
    por: l.por,
  }))
}

function db(de: Executor) {
  return de as unknown as Transacao
}
