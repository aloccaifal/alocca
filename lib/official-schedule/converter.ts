import type { Turno } from "@/components/classes/classes-data"
import type { AulaNoTurno, Dia } from "@/components/classes/detail-data"

/** Uma aula do horário como o leitor a monta, antes de virar o payload da importação. */
export type AulaDoHorario = {
  curso: string
  codigo: string
  turno: Turno
  dia: Dia
  faixa: number
  disciplina: string
  docente: string
  local: string
}
import { normalizarTitulo } from "@/components/import/spreadsheet"
import type { Curso, NivelCurso } from "@/components/registry/registry-data"
import { courseWithoutLevel, type ParsedTitle, parseTitle } from "./title"
import type { ReadBlock, ReadPage } from "./model"

export type LessonStatus = "ok" | "revisar" | "problema"

export type ConvertedLesson = {
  /**
   * Identifica a aula lida para a correção na prévia (RF023): página, turma, turno, dia, faixa e a
   * posição do grupo na célula. A mesma leitura dá sempre o mesmo id.
   */
  id: string
  lesson: AulaDoHorario
  status: LessonStatus
  action: "inclui" | "atualiza"
  note: string
  lab: string | null
  /** Relógio da margem do PDF diferente do semestre configurado no mesmo slot. */
  mismatch: { pdf: string; semester: string } | null
  /** O texto da célula não separou com certeza (duas turmas no mesmo slot, célula dividida). */
  ambiguous: boolean
  /**
   * Os grupos da faixa como o PDF os traz, cada um com a sua disciplina, docentes e laboratório. A tela
   * mostra a aula junta (a memória dela guarda uma aula por faixa); a importação manda uma aula por
   * disciplina, para a turma dividida em grupos com disciplinas diferentes (Robótica num laboratório,
   * Sistemas de Comunicação no outro) não virar uma disciplina com os dois nomes.
   */
  groups?: { disciplina: string; docente: string; lab: string | null }[]
  /** Horário da faixa como o PDF escreve — é o que vira `faixa_horario.inicio/fim` no banco. */
  schedule: { inicio: string; fim: string }
  /** Página do PDF onde a célula foi lida — sem isso, "vou conferir no arquivo" é impossível. */
  pagina: number
  /** Título da página como o PDF o escreve, para conferir contra o curso do cadastro. */
  verbatimTitle: string
  /** Corrigida na prévia (RF023): a disciplina, o docente, a faixa ou o laboratório são os da pessoa. */
  corrigida?: boolean
}

export type IgnoredPage = { pagina: number; title: string; reason: string }
export type PageProblem = {
  pagina: number
  schoolClass: string
  reason: string
  /** O problema é só o curso que falta no cadastro: a tela o oferece na lista de cursos. */
  missingCourse?: boolean
}

/** A nota das aulas de uma turma dividida em laboratórios na mesma faixa (RF021). */
export const NOTA_DA_TURMA_DIVIDIDA = "turma dividida em laboratórios"

const labKey = (lab: string) => lab.trim().toLowerCase()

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

function clockTime(schedule: string): string | null {
  const m = schedule.match(/^(\d{1,2})h(\d{2})$/)
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null
}

/**
 * O curso do cadastro que a página descreve. O nome sozinho não basta: o documento tem Química técnica,
 * "SUBSEQUENTE EM QUÍMICA" e "LICENCIATURA EM QUÍMICA", três cursos. Primeiro vale o nome com o nível
 * ("Subsequente em Mecânica"); depois o nome sem ele, e então o nível decide: o que o título escreve
 * por palavra exige o mesmo nível no cadastro; o que sai do formato do código só desempata.
 */
function findCourse(
  title: ParsedTitle,
  courses: Curso[],
  aliases: Record<string, string> = {},
): Curso | null {
  if (!title.curso) return null
  const full = normalizarTitulo(title.fullCourse || title.curso)
  const base = normalizarTitulo(title.curso)
  for (const key of [full, base]) {
    const alias = aliases[key]
    const pointed = alias ? courses.find((c) => c.sigla.toUpperCase() === alias.toUpperCase()) : undefined
    if (pointed) return pointed
  }
  const byFull = courses.filter((c) => normalizarTitulo(c.nome) === full || normalizarTitulo(c.sigla) === full)
  if (byFull.length === 1) return byFull[0]
  const candidates = byFull.length
    ? byFull
    : courses.filter((c) => normalizarTitulo(courseWithoutLevel(c.nome)) === base || normalizarTitulo(c.sigla) === base)
  if (title.levelByWord) {
    const same = candidates.filter((c) => c.nivel === title.nivel)
    return same.length === 1 ? same[0] : null
  }
  if (candidates.length === 1) return candidates[0]
  const same = candidates.filter((c) => c.nivel === title.nivel)
  return same.length === 1 ? same[0] : null
}

/** O curso como a página o declara: com o nível, quando o título o escreve por palavra. */
const courseInPdfOf = (title: ParsedTitle, pageTitle: string) => title.fullCourse || title.curso || pageTitle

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
  context: ConversionContext,
): ConversionResult {
  const ignored: IgnoredPage[] = []
  const problems: PageProblem[] = []
  const seen = new Map<string, number>()
  // Nível é por CURSO, não por grupo: uma página do curso pode não dizer nada ("SISTEMAS DE
  // INFORMAÇÃO - ELETIVAS") e outra dizer ("- 1º Período"). O curso inclui o nível que o título
  // escreve por palavra: "MECÂNICA - 611C" (técnico integrado) e "SUBSEQUENTE EM MECÂNICA-631C"
  // são cursos diferentes, e um não empresta o nível ao outro.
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
        courseInPdf: courseInPdfOf(title, verbatim),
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
  // Duas células no mesmo slot: o documento divide a célula em grupos lado a lado. A mesma
  // disciplina em laboratórios diferentes é a turma dividida em laboratórios (RF021), e cada grupo
  // é uma aula, com o docente e o laboratório dele. O resto (disciplinas diferentes, o mesmo
  // laboratório, grupo sem laboratório) o leitor não separa com certeza: vira uma aula, marcada,
  // sem perder texto, e a importação manda um grupo por disciplina.
  const written = new Map<string, ConvertedLesson[]>()
  const isLabSplit = (block: ReadBlock, atSlot: ConvertedLesson[]) =>
    !block.review &&
    !!block.disciplina &&
    !!block.lab &&
    atSlot.every(
      (w) =>
        !w.ambiguous &&
        (w.groups?.length ?? 1) === 1 &&
        w.lab !== null &&
        normalizarTitulo(w.lesson.disciplina) === normalizarTitulo(block.disciplina) &&
        labKey(w.lab) !== labKey(block.lab!),
    )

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
    const course = findCourse(title, context.courses, context.aliases)
    if (title.nivel) {
      const courseKey = courseInPdfOf(title, title.schoolClassName)
      const current = levelByCourse.get(courseKey)
      if (!current || (title.levelByWord && !current.byWord)) {
        levelByCourse.set(courseKey, { nivel: title.nivel, byWord: title.levelByWord })
      }
    }
    const courseReason = `Curso ${courseInPdfOf(title, page.title)} não cadastrado.`
    // O nome que vai na aula: o do cadastro quando existe; o do PDF quando não. Ler a página mesmo
    // sem curso é o que permite dizer quais turmas têm grade — e só essas valem um cadastro.
    const nameOfCourse = course?.nome ?? courseInPdfOf(title, page.title)
    if (!course) problems.push({ pagina: page.pagina, schoolClass: title.schoolClassName, reason: courseReason, missingCourse: true })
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
        const atSlot = written.get(key) ?? []
        const split = atSlot.length > 0 && isLabSplit(block, atSlot)
        const alreadyWritten = split ? undefined : atSlot[0]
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
          alreadyWritten.groups ??= []
          alreadyWritten.groups.push({ disciplina: block.disciplina ?? "", docente: block.teachers.join(" / "), lab: block.lab })
          alreadyWritten.ambiguous = true
          alreadyWritten.status = "revisar"
          alreadyWritten.note = [alreadyWritten.note, `outro grupo no mesmo slot: ${other}`]
            .filter(Boolean)
            .join(" · ")
          continue
        }
        const converted: ConvertedLesson = {
          id: `${page.pagina}|${code}|${timeSlot.turno}|${block.dia}|${timeSlot.order}|${atSlot.length + 1}`,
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
          groups: [{ disciplina: block.disciplina ?? "", docente: block.teachers.join(" / "), lab: block.lab }],
          schedule: { inicio: timeSlot.inicio, fim: timeSlot.fim },
          status: mismatch ? "revisar" : status,
          action: action,
          note: [note, mismatch ? mismatchNote : null].filter(Boolean).join(" · "),
          lab: block.lab,
          mismatch: mismatch,
          pagina: page.pagina,
          verbatimTitle: page.title,
        }
        if (split) {
          for (const w of [...atSlot, converted]) {
            if (!w.note.includes(NOTA_DA_TURMA_DIVIDIDA)) w.note = [w.note, NOTA_DA_TURMA_DIVIDIDA].filter(Boolean).join(" · ")
          }
        }
        groupOf(code, timeSlot.turno, page, title, course).lessons.push(converted)
        written.set(key, [...atSlot, converted])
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
