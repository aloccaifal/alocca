import { turmasAtuais } from "@/components/classes/store"
import type { AulaDoHorario } from "@/components/classes/store"
import type { Turno } from "@/components/classes/classes-data"
import type { AulaNoTurno, Dia } from "@/components/classes/detail-data"
import { normalizarTitulo } from "@/components/import/spreadsheet"
import { cursosAtuais, disciplinasForaAtuais, faixasPreparacaoAtuais } from "@/components/registry/registry-store"
import type { Curso, NivelCurso } from "@/components/registry/registry-data"
import { parseTitle } from "./title"
import type { ReadBlock, ReadPage } from "./model"

export type LessonStatus = "ok" | "revisar" | "problema"

export type ConvertedLesson = {
  lesson: AulaDoHorario
  status: LessonStatus
  action: "inclui" | "atualiza"
  note: string
  lab: string | null
  /** Relógio da margem do PDF diferente do semestre configurado no mesmo slot. */
  mismatch: { pdf: string; semester: string } | null
  /** O texto da célula não separou com certeza (duas turmas no mesmo slot, célula dividida). */
  ambiguous: boolean
  /** Horário da faixa como o PDF escreve — é o que vira `faixa_horario.inicio/fim` no banco. */
  schedule: { inicio: string; fim: string }
  /** Página do PDF onde a célula foi lida — sem isso, "vou conferir no arquivo" é impossível. */
  pagina: number
  /** Título da página como o PDF o escreve, para conferir contra o curso do cadastro. */
  verbatimTitle: string
}

export type IgnoredPage = { pagina: number; title: string; reason: string }
export type PageProblem = { pagina: number; schoolClass: string; reason: string }

/**
 * Uma turma do PDF como a conferência a vê. Uma turma é um turno: a mesma página empilha
 * Manhã e Tarde como grupos separados. Toda decisão (aprovar, pular, cadastrar curso) é aqui.
 */
export type ConvertedClass = {
  codigo: string
  /** Nome do curso como o PDF o escreve — a sigla do cadastro pode ainda não existir. */
  courseInPdf: string
  /** Sigla do cadastro, ou null quando o curso do PDF não está cadastrado. */
  courseAcronym: string | null
  /** null quando o problema veio antes dos blocos e não dá para saber o turno. */
  turno: Turno | null
  /** Nível que o próprio título declara (PROEJA, Subsequente, Superior); null quando não diz. */
  nivel: NivelCurso | null
  pagina: number
  verbatimTitle: string
  lessons: ConvertedLesson[]
  situacao: "ok" | "revisar" | "problema"
  reason: string | null
}

export type ConversionResult = {
  /** Uma entrada por turma-turno, inclusive as que não viraram aula — é o que se confere. */
  classes: ConvertedClass[]
  /** Derivada de `turmas`: a mesma lista de aulas, na ordem dos grupos. */
  lessons: ConvertedLesson[]
  ignored: IgnoredPage[]
  problems: PageProblem[]
}

export type ConversionContext = {
  courses: Curso[]
  classes: { codigo: string; curso: string; turno: Turno }[]
  timeSlots: Record<Turno, AulaNoTurno[]>
  subjectsOutside: string[]
  /** Nome do PDF (normalizado) → sigla do cadastro, para quando o PDF escreve o nome torto. */
  aliases?: Record<string, string>
}

const DAYS: readonly string[] = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"]
const CLASS_CODE = /^\d{3}[A-Z]$/

export function currentContext(): ConversionContext {
  return {
    courses: cursosAtuais(),
    classes: turmasAtuais().map((t) => ({ codigo: t.codigo, curso: t.curso, turno: t.turno })),
    timeSlots: faixasPreparacaoAtuais(),
    subjectsOutside: disciplinasForaAtuais(),
  }
}

function clockTime(schedule: string): string | null {
  const m = schedule.match(/^(\d{1,2})h(\d{2})$/)
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null
}

function findCourse(
  name: string,
  courses: Curso[],
  aliases: Record<string, string> = {},
): Curso | null {
  if (!name) return null
  const target = normalizarTitulo(name)
  const alias = aliases[target]
  if (alias) {
    const pointed = courses.find((c) => c.sigla.toUpperCase() === alias.toUpperCase())
    if (pointed) return pointed
  }
  return (
    courses.find((c) => normalizarTitulo(c.nome) === target) ??
    courses.find((c) => normalizarTitulo(c.sigla) === target) ??
    null
  )
}

function outsideRoom(block: ReadBlock, subjectsOutside: string[]): boolean {
  return subjectsOutside.some((d) => normalizarTitulo(d) === normalizarTitulo(block.disciplina ?? ""))
}

function blockNotes(block: ReadBlock, outside: boolean): string[] {
  const notes: string[] = []
  if (block.review)
    notes.push(`Linhas do PDF: ${block.originalRows.map((l) => JSON.stringify(l)).join(" ")}`)
  if (block.lab) notes.push(`Laboratório: ${block.lab}`)
  if (outside) notes.push("fora da sala")
  return notes
}

function joinParts(current: string, fresh: string): string {
  if (!fresh) return current
  const parts = current
    .split(" / ")
    .map((p) => p.trim())
    .filter(Boolean)
  for (const part of fresh.split(" / ").map((p) => p.trim()).filter(Boolean))
    if (!parts.includes(part)) parts.push(part)
  return parts.join(" / ")
}

export function convertPages(
  pages: ReadPage[],
  context: ConversionContext = currentContext(),
): ConversionResult {
  const ignored: IgnoredPage[] = []
  const problems: PageProblem[] = []
  const seen = new Map<string, number>()
  // Nível é por CURSO, não por grupo: o documento escreve "MECÂNICA - 611C" numa página e
  // "SUBSEQUENTE EM MECÂNICA-612C" em outra. A palavra que o próprio documento usa vence o formato
  // do código, e o que se decide aqui vale para todas as turmas daquele curso no documento.
  const levelByCourse = new Map<string, { nivel: NivelCurso | null; byWord: boolean }>()
  // Um grupo por (turma, turno). Tudo que a conferência decide é por grupo, nunca por linha.
  const groups = new Map<string, ConvertedClass>()
  const groupOf = (
    code: string,
    shift: Turno | null,
    page: ReadPage,
    title: ReturnType<typeof parseTitle>,
    course: Curso | null,
  ): ConvertedClass => {
    const verbatim = page.title ?? ""
    const key = `${code.toLowerCase()}|${shift ?? "sem turno"}`
    let group = groups.get(key)
    if (!group) {
      group = {
        codigo: code,
        courseInPdf: title.curso || verbatim,
        courseAcronym: course?.sigla ?? null,
        turno: shift,
        nivel: title.nivel,
        pagina: page.pagina,
        verbatimTitle: verbatim,
        lessons: [],
        situacao: "ok",
        reason: null,
      }
      groups.set(key, group)
    }
    return group
  }
  const markProblem = (group: ConvertedClass, reason: string) => {
    group.situacao = "problema"
    group.reason = group.reason ? `${group.reason} · ${reason}` : reason
  }
  // Revisar nunca rebaixa um problema já marcado, e problema nunca volta para trás.
  const markForReview = (group: ConvertedClass) => {
    if (group.situacao === "ok") group.situacao = "revisar"
  }
  // A store guarda uma aula por (turma, turno, dia, faixa). Duas células no mesmo slot — o
  // documento divide a célula em grupos lado a lado — precisam virar uma aula, senão a segunda
  // sobrescreve a primeira sem ninguém ver.
  const written = new Map<string, ConvertedLesson>()

  for (const page of pages) {
    const title = parseTitle(page.title ?? "")
    if (!page.title?.trim()) {
      problems.push({ pagina: page.pagina, schoolClass: "", reason: "Página sem título de curso." })
      continue
    }
    if (title.type === "capa") {
      if (page.blocks.length)
        problems.push({
          pagina: page.pagina,
          schoolClass: page.title,
          reason: "Página de capa com blocos de aula.",
        })
      else ignored.push({ pagina: page.pagina, title: page.title, reason: "capa de curso ou seção" })
      continue
    }
    const code = CLASS_CODE.test(title.identifier) ? title.identifier : title.schoolClassName
    const course = findCourse(title.curso, context.courses, context.aliases)
    if (title.nivel) {
      const courseKey = title.curso || title.schoolClassName
      const current = levelByCourse.get(courseKey)
      if (!current || (title.levelByWord && !current.byWord)) {
        levelByCourse.set(courseKey, { nivel: title.nivel, byWord: title.levelByWord })
      }
    }
    const courseReason = `Curso ${title.curso || page.title} não cadastrado.`
    // O nome que vai na aula: o do cadastro quando existe; o do PDF quando não. Ler a página mesmo
    // sem curso é o que permite dizer quais turmas têm grade — e só essas valem um cadastro.
    const nameOfCourse = course?.nome ?? (title.curso || page.title)
    if (!course) problems.push({ pagina: page.pagina, schoolClass: title.schoolClassName, reason: courseReason })
    const origin = seen.get(code.toLowerCase())
    if (origin !== undefined) {
      const reason = `Página repetida para esta turma: a página ${origin} já a definiu.`
      problems.push({ pagina: page.pagina, schoolClass: code, reason })
      // Marca todos os grupos desta turma: a página repetida derruba o conteúdo dela, e quem
      // estiver olhando qualquer turno precisa ver que ali falta informação — não só o primeiro.
      const existing = [...groups.values()].filter((g) => g.codigo.toLowerCase() === code.toLowerCase())
      const targets = existing.length ? existing : [groupOf(code, null, page, title, course)]
      for (const classGroup of targets) markProblem(classGroup, reason)
      continue
    }
    seen.set(code.toLowerCase(), page.pagina)
    if (!page.blocks.length) {
      const reason = "Grade vazia: a página anuncia a turma mas não tem nenhuma aula."
      problems.push({ pagina: page.pagina, schoolClass: code, reason })
      markProblem(groupOf(code, null, page, title, course), reason)
      continue
    }

    for (const block of page.blocks) {
      if (!DAYS.includes(block.dia)) {
        problems.push({ pagina: page.pagina, schoolClass: code, reason: `Dia desconhecido: ${block.dia}.` })
        markForReview(groupOf(code, block.timeSlots[0]?.turno ?? null, page, title, course))
        continue
      }
      const outside = outsideRoom(block, context.subjectsOutside)
      const note = blockNotes(block, outside).join(" · ")
      const status: LessonStatus = block.review || !block.disciplina ? "revisar" : "ok"
      for (const timeSlot of block.timeSlots) {
        const configured = context.timeSlots[timeSlot.turno]?.find((f) => f.periodo === timeSlot.order)
        if (!configured) {
          problems.push({
            pagina: page.pagina,
            schoolClass: code,
            reason: `A ${timeSlot.turno} não tem ${timeSlot.order}ª faixa no semestre.`,
          })
          // A aula não tem para onde ir; o grupo fica marcado para a pessoa olhar, sem sumir.
          markForReview(groupOf(code, timeSlot.turno, page, title, course))
          continue
        }
        // Uma página de turma empilha turnos: a mesma turma é uma turma por turno.
        const action: ConvertedLesson["action"] = context.classes.some(
          (t) => t.codigo.toLowerCase() === code.toLowerCase() && t.turno === timeSlot.turno,
        )
          ? "atualiza"
          : "inclui"
        const start = clockTime(configured.horario)
        // A Nª aula é o que posiciona a célula na grade; o relógio da margem é metadado.
        // Desacordo de relógio não costuma apagar hora de aula: grava e marca para revisar.
        const mismatch =
          start && start !== timeSlot.inicio ? { pdf: timeSlot.inicio, semester: start } : null
        const mismatchNote = mismatch
          ? `o PDF marca ${mismatch.pdf} e o semestre tem ${mismatch.semester} na ${timeSlot.order}ª aula da ${timeSlot.turno}`
          : null
        const local = block.lab ?? (outside ? "fora" : "")
        const key = `${code.toLowerCase()}|${timeSlot.turno}|${block.dia}|${timeSlot.order}`
        const alreadyWritten = written.get(key)
        if (alreadyWritten) {
          const other = [block.disciplina ?? "", block.teachers.join(" / "), local]
            .filter(Boolean)
            .join(" · ")
          alreadyWritten.lesson.disciplina = joinParts(alreadyWritten.lesson.disciplina, block.disciplina ?? "")
          alreadyWritten.lesson.docente = joinParts(alreadyWritten.lesson.docente, block.teachers.join(" / "))
          alreadyWritten.lesson.local = joinParts(alreadyWritten.lesson.local, local)
          alreadyWritten.lab = [alreadyWritten.lab, block.lab]
            .filter(Boolean)
            .join(" / ")
          alreadyWritten.ambiguous = true
          alreadyWritten.status = "revisar"
          alreadyWritten.note = [alreadyWritten.note, `outro grupo no mesmo slot: ${other}`]
            .filter(Boolean)
            .join(" · ")
          continue
        }
        const converted: ConvertedLesson = {
          lesson: {
            curso: nameOfCourse,
            codigo: code,
            turno: timeSlot.turno,
            dia: block.dia as Dia,
            faixa: timeSlot.order,
            disciplina: block.disciplina ?? "",
            docente: block.teachers.join(" / "),
            local,
          },
          ambiguous: block.review,
          schedule: { inicio: timeSlot.inicio, fim: timeSlot.fim },
          status: mismatch ? "revisar" : status,
          action: action,
          note: [note, mismatch ? mismatchNote : null].filter(Boolean).join(" · "),
          lab: block.lab,
          mismatch: mismatch,
          pagina: page.pagina,
          verbatimTitle: page.title,
        }
        groupOf(code, timeSlot.turno, page, title, course).lessons.push(converted)
        written.set(key, converted)
      }
    }
    if (!course) {
      // O curso falta, mas a grade foi lida: marca os grupos criados para a tela oferecer o cadastro
      // sabendo quantas aulas estão presas ali. Sem blocos, fica o registro sem turno.
      const created = [...groups.values()].filter((g) => g.codigo.toLowerCase() === code.toLowerCase())
      const targets = created.length ? created : [groupOf(code, null, page, title, null)]
      for (const classGroup of targets) markProblem(classGroup, `${courseReason} Importe os cursos antes.`)
    }
  }
  // Situação do grupo: problema fica; senão qualquer aula imperfeita leva o grupo a revisar.
  const classes = [...groups.values()]
  for (const group of classes) {
    if (group.situacao !== "problema" && group.lessons.some((a) => a.status !== "ok")) group.situacao = "revisar"
  }
  // Fecha o nível de cada grupo pelo que se decidiu para o curso inteiro, não pela página que abriu o
  // grupo: a primeira página de um curso pode ser a que não diz nada.
  for (const group of groups.values()) {
    const ofCourse = levelByCourse.get(group.courseInPdf)
    if (ofCourse?.nivel) group.nivel = ofCourse.nivel
  }

  return { classes, lessons: classes.flatMap((t) => t.lessons), ignored, problems }
}
