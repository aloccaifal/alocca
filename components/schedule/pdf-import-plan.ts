import type { NivelCurso } from "@/components/registry/registry-data"
import { nameKey, suggestExistingCourse, suggestAcronym } from "@/lib/official-schedule/course"
import type { ConvertedClass } from "@/lib/official-schedule/converter"
import { type ClassDecision, classKey } from "./class-review"

export type CourseToCreate = {
  nome: string
  sigla: string
  nivel: NivelCurso | null
  classes: number
  lessons: number
  /** Curso do cadastro que pode ser o mesmo, escrito de outro jeito no PDF. */
  possible: { sigla: string; nome: string } | null
}

export type ImportPlan = {
  /** Cursos que faltam no cadastro E têm grade: cadastrar libera as aulas presas neles. */
  missingCourses: CourseToCreate[]
  /** Turmas sem curso cujo PDF não rendeu nenhuma aula — não vale cadastrar por elas. */
  withoutGrid: string[]
  /** Turmas cujo curso já está cadastrado: entram na importação sem decisão. */
  ready: ConvertedClass[]
  /** Turmas com ao menos uma célula que o leitor não separou com certeza. */
  ambiguous: ConvertedClass[]
}

/**
 * O que uma importação automática precisa decidir, separado de tela: o que entra sozinho, o que
 * precisa de um curso novo, o que fica de fora e o que precisa de olhar depois.
 */
export function importPlan(
  classes: ConvertedClass[],
  courses: { sigla: string; nome: string }[] = [],
): ImportPlan {
  const ready = classes.filter((t) => t.courseAcronym !== null)
  const missing = new Map<string, { classes: Set<string>; lessons: number; nivel: NivelCurso | null }>()
  for (const t of classes) {
    if (t.courseAcronym !== null) continue
    const current = missing.get(t.courseInPdf) ?? { classes: new Set<string>(), lessons: 0, nivel: null }
    current.classes.add(t.codigo.toLowerCase())
    current.lessons += t.lessons.length
    current.nivel ??= t.nivel
    missing.set(t.courseInPdf, current)
  }
  const missingCourses: CourseToCreate[] = []
  const withoutGrid = new Set<string>()
  for (const [name, info] of missing) {
    if (info.lessons === 0) {
      // Cadastrar curso por causa de turma sem grade só polui o cadastro.
      for (const t of classes) if (t.courseInPdf === name && t.lessons.length === 0) withoutGrid.add(t.codigo)
      continue
    }
    const possible = suggestExistingCourse(name, courses)
    missingCourses.push({
      nome: name,
      sigla: suggestAcronym(name),
      nivel: info.nivel,
      classes: info.classes.size,
      lessons: info.lessons,
      possible: possible ? { sigla: possible.sigla, nome: possible.nome } : null,
    })
  }
  return {
    missingCourses: missingCourses.sort((a, b) => b.lessons - a.lessons || a.nome.localeCompare(b.nome, "pt-BR")),
    withoutGrid: [...withoutGrid].sort((a, b) => a.localeCompare(b, "pt-BR")),
    ready: ready,
    ambiguous: classes.filter((t) => t.lessons.some((a) => a.ambiguous)),
  }
}

/**
 * Só entra na grade quem tem curso no cadastro. Turma de curso não cadastrado é escrita depois do
 * cadastro, nunca antes: uma turma apontando para curso inexistente não aparece em lugar nenhum.
 */
export function writableClasses(
  classes: ConvertedClass[],
  decisions: Record<string, ClassDecision> = {},
): ConvertedClass[] {
  return classes.filter((t) => t.courseAcronym !== null && decisions[classKey(t)] !== "pulada")
}

/** A chave que o conversor usa para o apelido de um curso escrito no PDF. */
export { nameKey as chaveDoNome }

/**
 * Caminho manual: entra o que a pessoa aprovou, nada além disso. "Não decidiu" não é aprovação —
 * usar {@link writableClasses} aqui gravaria o lote inteiro por engano.
 */
export function approvedClasses(
  classes: ConvertedClass[],
  decisions: Record<string, ClassDecision>,
): ConvertedClass[] {
  return classes.filter((t) => t.courseAcronym !== null && decisions[classKey(t)] === "aprovada")
}
