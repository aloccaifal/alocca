import { horario } from "@aloca/contracts"

import { dias } from "@/components/classes/detail-data"
import { cursosAtuais } from "@/components/registry/registry-store"
import type { LinhaHorario } from "@/components/schedule/schedule-logic"
import { SEMESTRE_DE_TRABALHO } from "@/components/semesters/semester-data"
import { semestresAtuais } from "@/components/semesters/semester-store"

import { normalizarTitulo } from "@/components/import/spreadsheet"
import type { ConvertedClass, ConvertedLesson } from "../official-schedule/converter"
import { titleCase } from "./text-case"

/**
 * O que a tela de importação manda para o banco. O payload é montado no navegador e validado de novo
 * pelo serviço (`horario.importarHorarioOficial`) antes de qualquer escrita.
 */
/**
 * Monta o payload a partir das turmas convertidas. Turma sem curso no cadastro fica de fora: no banco
 * não existe aula de curso que não existe.
 */
/**
 * Disciplina e docente escritos como o banco guarda. A memória da tela usa a mesma regra: se ela
 * guardasse "FÍSICA" e o banco "Física", a reimportação do mesmo PDF contaria aula alterada.
 */
export function comCaixaDoBanco<T extends { disciplina: string; docente: string }>(aula: T): T {
  return { ...aula, disciplina: titleCase(aula.disciplina), docente: titleCase(aula.docente.trim()) }
}

/**
 * As aulas que a faixa vira na importação. Grupos da mesma disciplina são uma aula, com os docentes e
 * os laboratórios juntos (turma dividida em dois laboratórios, RF021). Grupos de disciplinas
 * diferentes são aulas diferentes na mesma faixa (turma dividida em grupos), cada uma com os seus.
 */
export function partsOf(a: ConvertedLesson): { disciplina: string; docente: string; lab: string | null }[] {
  const byDiscipline = new Map<string, { disciplina: string; docente: string; lab: string | null }>()
  for (const g of a.groups ?? []) {
    const key = normalizarTitulo(g.disciplina)
    const seen = byDiscipline.get(key)
    if (!seen) byDiscipline.set(key, { ...g })
    else {
      seen.docente = joinNames(seen.docente, g.docente)
      seen.lab = joinNames(seen.lab ?? "", g.lab ?? "") || null
    }
  }
  // Sem grupos (aula montada fora do conversor), vai como está. Com grupos, sempre pelos grupos: a
  // mesma disciplina escrita com caixa diferente ("CAD APLICADO" e "CAD Aplicado") é uma aula só.
  if (!byDiscipline.size) return [{ disciplina: a.lesson.disciplina, docente: a.lesson.docente, lab: a.lab }]
  return [...byDiscipline.values()]
}

function joinNames(current: string, fresh: string): string {
  const parts = current.split(" / ").map((p) => p.trim()).filter(Boolean)
  for (const part of fresh.split(" / ").map((p) => p.trim()).filter(Boolean)) if (!parts.includes(part)) parts.push(part)
  return parts.join(" / ")
}

export function classesPayload(
  classes: ConvertedClass[],
  file: string,
  format: "pdf" | "planilha",
  options: { escopo: "completo" | "parcial"; valeAPartirDe?: string },
): horario.ImportacaoDoHorario | { error: string } {
  const lessons: horario.AulaImportada[] = []
  for (const schoolClass of classes) {
    if (!schoolClass.courseAcronym) continue
    const course = cursosAtuais().find((c) => c.sigla === schoolClass.courseAcronym)
    if (!course) continue
    for (const a of schoolClass.lessons) {
      for (const part of partsOf(a)) {
        lessons.push({
          schoolClass: schoolClass.codigo,
          turno: schoolClass.turno ?? a.lesson.turno,
          courseAcronym: course.sigla,
          courseName: course.nome,
          nivel: course.nivel,
          dia: a.lesson.dia,
          order: a.lesson.faixa,
          inicio: a.schedule.inicio,
          fim: a.schedule.fim,
          // O PDF escreve tudo em maiúsculas; o banco guarda "Física Geral III", "Rita de Cassia".
          disciplina: comCaixaDoBanco(part).disciplina,
          // "Sem laboratório" chega como string vazia em 45 aulas do PDF real e como null em 1131:
          // as duas viram null. Guardar "" no banco é um estado que significa a mesma coisa duas vezes.
          docente: comCaixaDoBanco(part).docente || null,
          lab: part.lab?.trim() || null,
        })
      }
    }
  }
  return montar(lessons, file, format, options)
}

/** Valida o payload como o serviço validará; o serviço confere de novo antes de escrever. */
function montar(
  lessons: horario.AulaImportada[],
  file: string,
  format: "pdf" | "planilha",
  options: { escopo: "completo" | "parcial"; valeAPartirDe?: string },
): horario.ImportacaoDoHorario | { error: string } {
  const semester = semestresAtuais().find((s) => s.codigo === SEMESTRE_DE_TRABALHO)
  if (!semester) return { error: `Semestre ${SEMESTRE_DE_TRABALHO} não está cadastrado.` }
  if (!lessons.length) return { error: "Nenhuma aula com curso cadastrado para gravar." }

  const result = horario.importarHorarioOficial.safeParse({
    semesterCode: semester.codigo,
    semesterStart: semester.inicio,
    semesterEnd: semester.fim,
    arquivo: file,
    formato: format,
    escopo: options.escopo,
    ...(options.valeAPartirDe ? { valeAPartirDe: options.valeAPartirDe } : {}),
    lessons: lessons,
  })
  return result.success
    ? result.data
    : { error: `Payload rejeitado: ${result.error.issues[0]?.message ?? "formato inválido"}` }
}

/**
 * Monta o payload das linhas válidas da planilha modelo. A planilha não traz o horário das faixas: ele
 * vem das faixas do semestre no banco. Ela é sempre parcial: deixar uma turma de fora não a encerra.
 */
export function planilhaPayload(
  linhas: LinhaHorario[],
  file: string,
  turnos: { nome: string; faixas: { ordem: number; inicio: string; fim: string }[] }[],
): horario.ImportacaoDoHorario | { error: string } {
  const lessons: horario.AulaImportada[] = []
  for (const l of linhas) {
    const course = cursosAtuais().find((c) => c.sigla === l.cursoSigla)
    if (!course || !l.turno || l.faixa == null) continue
    const faixa = turnos.find((t) => t.nome === l.turno)?.faixas.find((f) => f.ordem === l.faixa)
    if (!faixa) return { error: `A ${l.turno.toLowerCase()} do semestre não tem a ${l.faixa}ª aula: confira as faixas de horário antes de importar.` }
    const { disciplina, docente } = comCaixaDoBanco({ disciplina: l.disciplina, docente: l.docente })
    lessons.push({
      schoolClass: l.codigo,
      turno: l.turno,
      courseAcronym: course.sigla,
      courseName: course.nome,
      nivel: course.nivel,
      dia: dias[l.dia],
      order: l.faixa,
      inicio: faixa.inicio,
      fim: faixa.fim,
      disciplina,
      docente: docente || null,
      // O serviço liga a aula à sala pelo nome do laboratório no horário, como no PDF.
      lab: l.lab ? l.lab.lab || l.lab.codigo : null,
    })
  }
  return montar(lessons, file, "planilha", { escopo: "parcial" })
}

