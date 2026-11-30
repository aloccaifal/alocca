/**
 * Os registros que a importação do horário garante antes de mexer nas aulas: semestre, cursos,
 * turmas, disciplinas, docentes, `disciplina_turma` e faixas. Cada função devolve o mapa da chave do
 * PDF para o id do banco. Nome de disciplina e de docente casa por `chave_texto(nome)` no Postgres.
 */
import { schema, type Transacao } from "@aloca/database"
import type { horario } from "@aloca/contracts"
import { and, eq, inArray, sql } from "drizzle-orm"

import type { Semestre } from "../allocation/periods"
import { RegraRecusada } from "../errors"
import { copiarFaixasPadrao } from "../registry/time-slots"

export type ImportData = {
  semesterCode: string
  semesterStart: string
  semesterEnd: string
  lessons: horario.AulaImportada[]
  /** O turno de cada turma pelo código (`resolveClassShifts`). Sem ele, vale o turno da aula. */
  classShifts?: Map<string, string>
}

/** A chave da turma da aula: o código e o turno da turma, que na aula de contraturno não é o da faixa. */
export function classKey(data: Pick<ImportData, "classShifts">, a: { schoolClass: string; turno: string }): string {
  return `${a.schoolClass}|${data.classShifts?.get(a.schoolClass) ?? a.turno}`
}

/** A página de reoferta: "ALIMENTOS - REOFERTA", "LICENCIATURA EM LETRAS/ PORTUGUÊS - Reoferta". */
export function isReoffer(name: string): boolean {
  return /\breoferta\b/i.test(name)
}

/** Os docentes da aula: o PDF junta os de uma mesma célula com "/" ("Ana Lima / Caio Reis"). */
export function teacherNames(docente: string | null | undefined): string[] {
  return (docente ?? "")
    .split("/")
    .map((d) => d.trim())
    .filter(Boolean)
}

const SHIFT_ORDER = ["Manhã", "Tarde", "Noite"]

/**
 * O turno de cada turma do horário. A página de uma turma pode ter aulas em dois turnos: as do turno
 * com menos aulas são contraturno da mesma turma (RN24), e não outra turma. A turma que já existe no
 * semestre com esse código fica com o turno dela; a nova, com o turno da maioria das aulas (no
 * empate, o mais cedo).
 */
export async function resolveClassShifts(tx: Transacao, semesterId: number, data: ImportData): Promise<Map<string, string>> {
  // O código da turma não diferencia caixa (RN07): "941A" e "941a" são a mesma turma.
  const counts = new Map<string, Map<string, number>>()
  const first = new Map<string, { code: string; course: string }>()
  const spellings = new Map<string, Set<string>>()
  for (const a of data.lessons) {
    const key = a.schoolClass.toLowerCase()
    const byShift = counts.get(key) ?? new Map<string, number>()
    byShift.set(a.turno, (byShift.get(a.turno) ?? 0) + 1)
    counts.set(key, byShift)
    spellings.set(key, new Set([...(spellings.get(key) ?? []), a.schoolClass]))
    const seen = first.get(key)
    // O nome da turma é único no semestre (RN07): o mesmo código em dois cursos não vira uma turma só.
    if (seen && seen.course !== a.courseAcronym) {
      throw new RegraRecusada(`A turma ${seen.code} aparece em dois cursos no horário (${seen.course} e ${a.courseAcronym}). Confira o curso de cada página.`)
    }
    if (!seen) first.set(key, { code: a.schoolClass, course: a.courseAcronym })
  }
  const codes = [...counts.keys()]
  if (!codes.length) return new Map()
  const names = codes.flatMap((c) => [c, ...SHIFT_ORDER.map((s) => className(c, s))].map((n) => n.toLowerCase()))
  const existing = await tx
    .select({ nome: schema.turma.nome, turno: schema.turno.nome, curso: schema.curso.sigla })
    .from(schema.turma)
    .innerJoin(schema.turno, eq(schema.turno.id, schema.turma.turnoId))
    .innerJoin(schema.curso, eq(schema.curso.id, schema.turma.cursoId))
    .where(and(eq(schema.turma.semestreId, semesterId), inArray(sql`lower(${schema.turma.nome})`, names)))

  const output = new Map<string, string>()
  for (const [key, byShift] of counts) {
    // A turma de outro curso com o mesmo código é outra turma: não empresta o turno.
    const saved = new Set(
      existing.filter((e) => classCode(e.nome).toLowerCase() === key && e.curso === first.get(key)!.course).map((e) => e.turno),
    )
    const shift =
      saved.size === 1
        ? [...saved][0]
        : [...byShift].sort(([a, na], [b, nb]) => nb - na || SHIFT_ORDER.indexOf(a) - SHIFT_ORDER.indexOf(b))[0][0]
    // Cada grafia do código usada no horário acha o turno: a chave da turma usa o código como veio.
    for (const code of spellings.get(key)!) output.set(code, shift)
  }
  return output
}

const REGISTRY_LEVEL: Record<string, "tecnico_integrado" | "subsequente" | "proeja" | "superior"> = {
  "Técnico integrado": "tecnico_integrado",
  Subsequente: "subsequente",
  PROEJA: "proeja",
  Superior: "superior",
}

/**
 * `turma.nome` é único no semestre, mas o PDF usa o mesmo código no Manhã e no Tarde. O nome carrega
 * os dois e `classCode` desfaz. É o único lugar onde essa regra mora.
 */
export function className(code: string, shiftName: string): string {
  return `${code} ${shiftName}`
}

export function classCode(name: string): string {
  return name.replace(/ (Manhã|Tarde|Noite)$/i, "")
}

/** `tx.execute` do node-postgres devolve `{ rows }`; o PGlite, o array. Aqui sai sempre o array. */
export async function runQuery<T>(tx: Transacao, query: Parameters<Transacao["execute"]>[0]): Promise<T[]> {
  const result = (await tx.execute(query)) as unknown as { rows?: T[] } | T[]
  return Array.isArray(result) ? result : (result.rows ?? [])
}

/** Espelho em JS de `chave_texto(text)`: só casa no JS o que o Postgres já casou. */
export function textKey(text: string): string {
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

export async function ensureSemester(tx: Transacao, data: ImportData): Promise<Semestre> {
  const { semestre } = schema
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
  // O semestre novo nasce com as faixas padrão; a importação só acrescenta as que faltarem.
  await copiarFaixasPadrao(tx, inserted.id)
  return inserted
}

export async function ensureCourses(tx: Transacao, data: ImportData): Promise<Map<string, number>> {
  const { curso } = schema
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

/**
 * Chave `"211C|Manhã"` → `turma.id`. A turma nova se chama "211C Manhã"; a que já existe é achada por
 * esse nome ou só pelo código, no mesmo turno ("211C", como a semente e o cadastro à mão gravam).
 */
export async function ensureClasses(
  tx: Transacao,
  semesterId: number,
  courses: Map<string, number>,
  shifts: Map<string, number>,
  data: ImportData,
): Promise<Map<string, number>> {
  const { turma } = schema
  const requested = new Map<string, { nome: string; courseId: number; shiftId: number }>()
  for (const a of data.lessons) {
    const courseId = courses.get(a.courseAcronym)
    // O turno da turma, não o da aula: a aula de contraturno é da mesma turma.
    const classShift = data.classShifts?.get(a.schoolClass) ?? a.turno
    const shiftId = shifts.get(classShift)
    if (courseId === undefined || shiftId === undefined) continue
    requested.set(classKey(data, a), { nome: className(a.schoolClass, classShift), courseId, shiftId })
  }
  if (!requested.size) return new Map()

  const unique = new Map<string, { nome: string; courseId: number; shiftId: number }>()
  for (const t of requested.values()) unique.set(t.nome.toLowerCase(), t)
  const names = [...unique.keys()]
  const codes = [...new Set(names.map(classCode))]
  const existing = await tx
    .select({ id: turma.id, nome: turma.nome, turnoId: turma.turnoId, cursoId: turma.cursoId })
    .from(turma)
    .where(and(eq(turma.semestreId, semesterId), inArray(sql`lower(${turma.nome})`, [...names, ...codes])))
  const byName = new Map<string, number>()
  const acronymOf = new Map([...courses].map(([sigla, id]) => [id, sigla]))
  for (const [n, t] of unique) {
    const sameName = existing.find((e) => e.nome.toLowerCase() === n)
    // A turma com esse nome já é de outro curso: o nome é único no semestre (RN07), então não dá para
    // criar outra, e reaproveitá-la ligaria as disciplinas do curso errado a ela.
    if (sameName && sameName.cursoId !== t.courseId) {
      const [ofCourse] = await tx.select({ sigla: schema.curso.sigla }).from(schema.curso).where(eq(schema.curso.id, sameName.cursoId))
      throw new RegraRecusada(
        `A turma ${sameName.nome} já é do curso ${ofCourse?.sigla ?? "de outro curso"}, e o horário a traz no curso ${acronymOf.get(t.courseId) ?? ""}. Confira o curso da página ou o da turma.`,
      )
    }
    const found =
      sameName ??
      // Só pelo código: no mesmo turno e do mesmo curso. A de outro curso é outra turma.
      existing.find((e) => e.nome.toLowerCase() === classCode(n) && e.turnoId === t.shiftId && e.cursoId === t.courseId)
    if (found) byName.set(n, found.id)
  }
  // A turma de reoferta é marcada (decisão 14): o PDF a chama "ALIMENTOS - REOFERTA".
  const reoffers = [...byName].filter(([n]) => isReoffer(n)).map(([, id]) => id)
  if (reoffers.length) await tx.update(turma).set({ reoferta: true }).where(and(inArray(turma.id, reoffers), eq(turma.reoferta, false)))
  const missing = names.filter((n) => !byName.has(n))
  if (missing.length) {
    const inserted = await tx
      .insert(turma)
      .values(
        missing.map((n) => {
          const t = unique.get(n)!
          return {
            semestreId: semesterId,
            cursoId: t.courseId,
            turnoId: t.shiftId,
            nome: t.nome,
            origemCadastro: "horario_oficial" as const,
            deIngresso: false,
            reoferta: isReoffer(t.nome),
          }
        }),
      )
      .returning({ id: turma.id, nome: turma.nome })
    for (const t of inserted) byName.set(t.nome.toLowerCase(), t.id)
  }
  const output = new Map<string, number>()
  for (const [key, t] of requested) {
    const id = byName.get(t.nome.toLowerCase())
    if (id !== undefined) output.set(key, id)
  }
  return output
}

/** Chave `"EDI|Matemática"` → `disciplina.id`. Quem casa o nome é o índice único do Postgres. */
export async function ensureSubjects(tx: Transacao, courses: Map<string, number>, data: ImportData): Promise<Map<string, number>> {
  const { disciplina } = schema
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
  const candidates = [...new Map([...requested.values()].map((t) => [`${t.courseId}|${textKey(t.nome)}`, t] as const)).values()]
  const missing = candidates.filter((t) => !byKey.has(`${t.courseId}|${textKey(t.nome)}`))
  if (missing.length) {
    // Se a normalização do JS divergir da do banco, a constraint decide e a reconsulta recupera o id.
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

/** Nome do docente como veio no PDF → `docente.id`. */
export async function ensureTeachers(tx: Transacao, data: ImportData): Promise<Map<string, number>> {
  const { docente } = schema
  const names = [...new Set(data.lessons.flatMap((a) => teacherNames(a.docente)))]
  if (!names.length) return new Map()
  const byName = async (list: string[]) =>
    runQuery<{ id: number; nome: string }>(
      tx,
      sql`select id, nome from docente where chave_texto(nome) in (${sql.join(
        list.map((n) => sql`chave_texto(${n})`),
        sql`,`,
      )})`,
    )
  const byKey = new Map((await byName(names)).map((r) => [textKey(r.nome), r.id]))
  const missing = [...new Map(names.map((n) => [textKey(n), n] as const)).values()].filter((n) => !byKey.has(textKey(n)))
  if (missing.length) {
    await tx.insert(docente).values(missing.map((nome) => ({ nome }))).onConflictDoNothing()
    for (const r of await byName(missing)) byKey.set(textKey(r.nome), r.id)
  }
  const output = new Map<string, number>()
  for (const n of names) {
    const id = byKey.get(textKey(n))
    if (id !== undefined) output.set(n, id)
  }
  return output
}

/** Chave `"<turmaId>|<disciplinaId>"` → `disciplina_turma.id`. */
export async function ensureClassSubjects(
  tx: Transacao,
  classes: Map<string, number>,
  subjects: Map<string, number>,
  data: ImportData,
): Promise<Map<string, number>> {
  const { disciplinaTurma } = schema
  const pairs = new Map<string, { classId: number; subjectId: number }>()
  for (const a of data.lessons) {
    const classId = classes.get(classKey(data, a))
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
  for (const key of pairs.keys()) {
    const id = byPair.get(key)
    if (id !== undefined) output.set(key, id)
  }
  return output
}

/**
 * Para cada `disciplina_turma` do PDF, os docentes passam a ser exatamente os do PDF. O vínculo não
 * tem vigência: o que valia antes fica no histórico (`comAutor`).
 */
export async function syncTeachers(
  tx: Transacao,
  classSubjects: Map<string, number>,
  classes: Map<string, number>,
  subjects: Map<string, number>,
  teachers: Map<string, number>,
  data: ImportData,
): Promise<void> {
  const { disciplinaTurmaDocente } = schema
  const wanted = new Map<number, Set<number>>()
  for (const a of data.lessons) {
    const classId = classes.get(classKey(data, a))
    const subjectId = subjects.get(`${a.courseAcronym}|${a.disciplina}`)
    if (classId === undefined || subjectId === undefined) continue
    const classSubjectId = classSubjects.get(`${classId}|${subjectId}`)
    if (classSubjectId === undefined) continue
    const set = wanted.get(classSubjectId) ?? new Set<number>()
    for (const name of teacherNames(a.docente)) {
      const teacherId = teachers.get(name)
      if (teacherId !== undefined) set.add(teacherId)
    }
    wanted.set(classSubjectId, set)
  }
  if (!wanted.size) return

  const current = await tx
    .select({ dt: disciplinaTurmaDocente.disciplinaTurmaId, d: disciplinaTurmaDocente.docenteId })
    .from(disciplinaTurmaDocente)
    .where(inArray(disciplinaTurmaDocente.disciplinaTurmaId, [...wanted.keys()]))
  const has = new Set(current.map((r) => `${r.dt}|${r.d}`))
  for (const r of current) {
    if (!wanted.get(r.dt)!.has(r.d)) {
      await tx
        .delete(disciplinaTurmaDocente)
        .where(and(eq(disciplinaTurmaDocente.disciplinaTurmaId, r.dt), eq(disciplinaTurmaDocente.docenteId, r.d)))
    }
  }
  const added = [...wanted].flatMap(([dt, ds]) => [...ds].filter((d) => !has.has(`${dt}|${d}`)).map((d) => ({ disciplinaTurmaId: dt, docenteId: d })))
  if (added.length) await tx.insert(disciplinaTurmaDocente).values(added).onConflictDoNothing()
}

/**
 * Chave `"Manhã|1"` → `faixa_horario.id`. A faixa que falta no semestre entra com
 * o horário do PDF. A que já existe não muda: se o PDF traz outro horário para
 * ela, a importação é recusada, para o horário oficial não ser trocado sem aviso.
 */
export async function ensureTimeSlots(
  tx: Transacao,
  semesterId: number,
  shifts: Map<string, number>,
  data: ImportData,
): Promise<Map<string, number>> {
  const { faixaHorario } = schema
  const requested = new Map<string, { shiftId: number; order: number; inicio: string; fim: string }>()
  for (const a of data.lessons) {
    const shiftId = shifts.get(a.turno)
    if (shiftId === undefined) continue
    requested.set(`${a.turno}|${a.order}`, { shiftId, order: a.order, inicio: a.inicio, fim: a.fim })
  }
  if (!requested.size) return new Map()

  const read = () =>
    tx
      .select({ id: faixaHorario.id, shiftId: faixaHorario.turnoId, order: faixaHorario.ordem, inicio: faixaHorario.inicio, fim: faixaHorario.fim })
      .from(faixaHorario)
      .where(eq(faixaHorario.semestreId, semesterId))
  const existing = await read()
  const byKey = new Map(existing.map((f) => [`${f.shiftId}|${f.order}`, f.id]))
  const shiftNames = new Map([...shifts].map(([nome, id]) => [id, nome]))
  const divergent = [...requested.values()].flatMap((f) => {
    const slot = existing.find((e) => e.shiftId === f.shiftId && e.order === f.order)
    const stored = slot && { inicio: slot.inicio.slice(0, 5), fim: slot.fim.slice(0, 5) }
    return stored && (stored.inicio !== f.inicio || stored.fim !== f.fim) ? [{ ...f, stored }] : []
  })
  if (divergent.length) {
    const [{ codigo }] = await tx.select({ codigo: schema.semestre.codigo }).from(schema.semestre).where(eq(schema.semestre.id, semesterId))
    const lines = divergent
      .sort((a, b) => a.shiftId - b.shiftId || a.order - b.order)
      .map(
        (f) =>
          `A ${f.order}ª aula da ${(shiftNames.get(f.shiftId) ?? "").toLowerCase()} está ${f.inicio}–${f.fim} no PDF, mas a faixa de ${codigo} é ${f.stored.inicio}–${f.stored.fim}.`,
      )
    throw new RegraRecusada(`${lines.join(" ")} Ajuste as faixas de horário em Cadastros antes de importar.`)
  }
  const added = [...new Map([...requested.values()].map((f) => [`${f.shiftId}|${f.order}`, f] as const)).values()].filter(
    (f) => !byKey.has(`${f.shiftId}|${f.order}`),
  )
  if (added.length) {
    await tx
      .insert(faixaHorario)
      .values(added.map((f) => ({ semestreId: semesterId, turnoId: f.shiftId, ordem: f.order, inicio: f.inicio, fim: f.fim })))
      .onConflictDoNothing()
    for (const f of await read()) byKey.set(`${f.shiftId}|${f.order}`, f.id)
  }
  const output = new Map<string, number>()
  for (const [key, f] of requested) {
    const id = byKey.get(`${f.shiftId}|${f.order}`)
    if (id !== undefined) output.set(key, id)
  }
  return output
}
