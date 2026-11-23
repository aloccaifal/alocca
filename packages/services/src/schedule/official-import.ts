/**
 * Importação do horário oficial (RF020; RN56).
 *
 * Cada importação é uma versão nova que vale a partir de uma data. A aula do PDF que não mudou
 * continua sendo a mesma linha, com a sala que tinha; a que mudou ou saiu termina na véspera; a que
 * entrou nasce na data e recebe sala como `incluirAula` daria. Aula feita à mão
 * (`versao_horario_id` nulo) não é tocada: a do PDF que bate com ela volta como pendência.
 */
import { comAutor, schema, type Transacao } from "@aloca/database"
import { horario } from "@aloca/contracts"
import { and, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm"

import { travarTurma } from "../allocation/classes"
import { gravarAula } from "../allocation/lessons"
import { exigirSemestreAberto, inicioDasMudancas, type Semestre } from "../allocation/periods"
import { encerrarAulas } from "../allocation/subjects"
import { RegraRecusada } from "../errors"
import { alteracao } from "../operation"
import { groupLessons } from "./grouping"
import {
  className,
  ensureClassSubjects,
  ensureClasses,
  ensureCourses,
  ensureSemester,
  ensureSubjects,
  ensureTeachers,
  ensureTimeSlots,
  syncTeachers,
} from "./records"

const DAY_TO_NUMBER: Record<string, number> = { Segunda: 1, Terça: 2, Quarta: 3, Quinta: 4, Sexta: 5, Sábado: 6 }

const dataNaTela = (iso: string) => iso.split("-").reverse().join("/")

/** Identidade da aula entre versões: disciplina da turma, dia, faixas e laboratório. */
function lessonKey(classSubjectId: number, weekday: number, slotIds: number[], lab: string | null) {
  return `${classSubjectId}|${weekday}|${[...slotIds].sort((a, b) => a - b).join(",")}|${lab ?? ""}`
}

/**
 * A primeira versão do semestre vale desde o início dele (ou da data pedida): não há o que proteger
 * no passado, porque nada do PDF valeu antes. As seguintes seguem RN56.
 */
async function startDate(tx: Transacao, semestre: Semestre, pedido: string | undefined): Promise<string> {
  const [previous] = await tx
    .select({ id: schema.versaoHorario.id })
    .from(schema.versaoHorario)
    .where(eq(schema.versaoHorario.semestreId, semestre.id))
    .limit(1)
  if (previous) return inicioDasMudancas(semestre, pedido)
  exigirSemestreAberto(semestre)
  const inicio = pedido ?? semestre.inicio
  if (inicio < semestre.inicio) {
    throw new RegraRecusada(`A data fica antes do início do semestre ${semestre.codigo} (${dataNaTela(semestre.inicio)}).`)
  }
  if (inicio > semestre.fim) throw new RegraRecusada(`A data fica depois do fim do semestre ${semestre.codigo}.`)
  return inicio
}

export const importarHorarioOficial = alteracao({
  area: "horario_oficial",
  entrada: horario.importarHorarioOficial,
  async executar(ctx, data): Promise<horario.ResultadoDaImportacao> {
    return comAutor(
      ctx.db,
      ctx.usuario.id,
      async (tx) => {
        // Uma importação por vez: duas ao mesmo tempo leriam o mesmo conjunto de docentes e
        // gravariam a mistura dos dois PDFs (syncTeachers lê e depois apaga e insere).
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext('aloca:importar_horario_oficial'))`)
        const semestre = await ensureSemester(tx, data)
        const inicio = await startDate(tx, semestre, data.valeAPartirDe)

        const shifts = new Map((await tx.select().from(schema.turno)).map((t) => [t.nome, t.id]))
        const courses = await ensureCourses(tx, data)
        const classes = await ensureClasses(tx, semestre.id, courses, shifts, data)
        const subjects = await ensureSubjects(tx, courses, data)
        const teachers = await ensureTeachers(tx, data)
        const classSubjects = await ensureClassSubjects(tx, classes, subjects, data)
        await syncTeachers(tx, classSubjects, classes, subjects, teachers, data)
        const timeSlots = await ensureTimeSlots(tx, semestre.id, shifts, data)

        const [last] = await tx
          .select({ numero: schema.versaoHorario.numero })
          .from(schema.versaoHorario)
          .where(eq(schema.versaoHorario.semestreId, semestre.id))
          .orderBy(desc(schema.versaoHorario.numero))
          .limit(1)
        const [version] = await tx
          .insert(schema.versaoHorario)
          .values({
            semestreId: semestre.id,
            numero: (last?.numero ?? 0) + 1,
            arquivo: data.arquivo,
            formato: data.formato,
            importadaPor: ctx.usuario.id,
          })
          .returning()

        // Alcance: o PDF inteiro responde pelo semestre todo; o parcial, só pelas turmas enviadas.
        const scope =
          data.escopo === "completo"
            ? (await tx.select({ id: schema.turma.id }).from(schema.turma).where(eq(schema.turma.semestreId, semestre.id))).map((t) => t.id)
            : [...new Set(classes.values())]
        const locked = new Map<number, Awaited<ReturnType<typeof travarTurma>>>()
        for (const id of [...scope].sort((a, b) => a - b)) locked.set(id, await travarTurma(tx, id))

        const current = scope.length
          ? await tx
              .select({ aula: schema.aula, turmaId: schema.disciplinaTurma.turmaId })
              .from(schema.aula)
              .innerJoin(schema.disciplinaTurma, eq(schema.disciplinaTurma.id, schema.aula.disciplinaTurmaId))
              .where(
                and(
                  inArray(schema.disciplinaTurma.turmaId, scope),
                  or(isNull(schema.aula.vigenteAte), gte(schema.aula.vigenteAte, inicio)),
                ),
              )
          : []
        const slotsOf = new Map<number, number[]>()
        if (current.length) {
          const rows = await tx
            .select()
            .from(schema.aulaFaixa)
            .where(inArray(schema.aulaFaixa.aulaId, current.map((c) => c.aula.id)))
          for (const r of rows) slotsOf.set(r.aulaId, [...(slotsOf.get(r.aulaId) ?? []), r.faixaHorarioId])
        }

        // Só a aula do PDF aberta e que já vale na data pode ser "a mesma". A que tem fim marcado
        // depois da data é encurtada; a que só começa depois dela sai (encerrarAulas apaga a que não
        // começou) — mantê-la deixaria a turma sem a aula entre a data e o começo dela.
        const fromPdf = new Map<string, number[]>()
        const toClose: number[] = []
        const manual: { id: number; turmaId: number; classSubjectId: number; weekday: number; slots: Set<number> }[] = []
        for (const { aula, turmaId } of current) {
          const slots = slotsOf.get(aula.id) ?? []
          if (aula.versaoHorarioId === null) {
            manual.push({ id: aula.id, turmaId, classSubjectId: aula.disciplinaTurmaId, weekday: aula.diaSemana, slots: new Set(slots) })
          } else if (aula.vigenteAte === null && aula.vigenteDesde <= inicio) {
            const key = lessonKey(aula.disciplinaTurmaId, aula.diaSemana, slots, aula.laboratorioNoHorario)
            fromPdf.set(key, [...(fromPdf.get(key) ?? []), aula.id])
          } else {
            toClose.push(aula.id)
          }
        }

        // As faixas já tomadas por turma e dia, pelas aulas mantidas e pelas que entram: o PDF que põe
        // duas aulas na mesma faixa da turma grava só a primeira, e a outra vira pendência.
        const occupied = new Map<string, Set<number>>()
        const occupy = (classId: number, weekday: number, slotIds: number[]) => {
          const key = `${classId}|${weekday}`
          const slots = occupied.get(key) ?? new Set<number>()
          for (const s of slotIds) slots.add(s)
          occupied.set(key, slots)
        }
        const isTaken = (classId: number, weekday: number, slotIds: number[]) =>
          slotIds.some((s) => occupied.get(`${classId}|${weekday}`)?.has(s))

        let kept = 0
        const toCreate: { classId: number; classSubjectId: number; weekday: number; slotIds: number[]; lab: string | null; group: ReturnType<typeof groupLessons>[number] }[] = []
        for (const group of groupLessons(data.lessons)) {
          const classId = classes.get(`${group.schoolClass}|${group.turno}`)
          const subjectId = subjects.get(`${group.courseAcronym}|${group.disciplina}`)
          const classSubjectId = classId !== undefined && subjectId !== undefined ? classSubjects.get(`${classId}|${subjectId}`) : undefined
          const weekday = DAY_TO_NUMBER[group.dia]
          const slotIds = group.orders.map((o) => timeSlots.get(`${group.turno}|${o}`))
          if (classId === undefined || classSubjectId === undefined || weekday === undefined || slotIds.some((s) => s === undefined)) continue
          const ids = slotIds as number[]
          const same = fromPdf.get(lessonKey(classSubjectId, weekday, ids, group.lab))
          if (same?.length) {
            same.shift()
            kept++
            occupy(classId, weekday, ids)
          } else {
            toCreate.push({ classId, classSubjectId, weekday, slotIds: ids, lab: group.lab, group })
          }
        }
        for (const ids of fromPdf.values()) toClose.push(...ids)

        // Encerra antes de gravar: a sala que a aula antiga solta pode ser a da nova.
        await encerrarAulas(tx, toClose, inicio)

        const pendencias: horario.PendenciaDaImportacao[] = []
        let created = 0
        for (const c of toCreate) {
          // A aula feita à mão manda no horário dela e na disciplina dela: a do PDF que bate no mesmo
          // horário, ou que é da disciplina que alguém mexeu à mão na turma (uma aula movida de
          // segunda para sexta), não entra — senão a disciplina voltaria duplicada.
          const clash = manual.find(
            (m) =>
              m.turmaId === c.classId &&
              (m.classSubjectId === c.classSubjectId || (m.weekday === c.weekday && c.slotIds.some((s) => m.slots.has(s)))),
          )
          const pending = { turma: className(c.group.schoolClass, c.group.turno), disciplina: c.group.disciplina, dia: c.group.dia, faixas: c.group.orders }
          if (clash) {
            pendencias.push({ ...pending, motivo: "aula_manual", aulaManualId: clash.id })
            continue
          }
          if (isTaken(c.classId, c.weekday, c.slotIds)) {
            pendencias.push({ ...pending, motivo: "choque_no_pdf", aulaManualId: null })
            continue
          }
          occupy(c.classId, c.weekday, c.slotIds)
          const turma = locked.get(c.classId) ?? (await travarTurma(tx, c.classId))
          await gravarAula(
            tx,
            {
              disciplinaTurmaId: c.classSubjectId,
              diaSemana: c.weekday,
              faixaIds: c.slotIds,
              laboratorioNoHorario: c.lab,
              vigenteDesde: inicio,
              versaoHorarioId: version.id,
            },
            turma,
            semestre,
            ctx.usuario.id,
          )
          created++
        }

        return {
          versao: version.numero,
          turmas: new Set(data.lessons.map((l) => `${l.schoolClass}|${l.turno}`)).size,
          mantidas: kept,
          encerradas: toClose.length,
          novas: created,
          inicio,
          pendencias,
        }
      },
      { detalhe: `Importação do horário oficial ${data.arquivo}` },
    )
  },
})
