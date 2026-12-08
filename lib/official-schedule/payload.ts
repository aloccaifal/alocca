import { horario } from "@aloca/contracts"

import type { Curso } from "@/components/registry/registry-data"

/** O semestre de trabalho, como o banco o tem: a página o lê e o passa para a tela. */
export type SemestreDaImportacao = { codigo: string; inicio: string; fim: string }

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
 * As aulas que a faixa vira na importação. Grupos de disciplinas diferentes são aulas diferentes na
 * mesma faixa (turma dividida em grupos), cada uma com os seus. A mesma disciplina em laboratórios
 * diferentes também (turma dividida em laboratórios, RF021): cada grupo vai com o seu docente e o
 * seu laboratório. No mesmo laboratório, ou sem laboratório num dos grupos, é uma aula, com os
 * docentes juntos.
 */
export function partsOf(a: ConvertedLesson): { disciplina: string; docente: string; lab: string | null }[] {
  const byDiscipline = new Map<string, { disciplina: string; docente: string; lab: string | null }[]>()
  const labKey = (lab: string) => lab.trim().toLowerCase()
  for (const g of a.groups ?? []) {
    const key = normalizarTitulo(g.disciplina)
    const parts = byDiscipline.get(key) ?? []
    const seen = g.lab ? parts.find((p) => !p.lab || labKey(p.lab) === labKey(g.lab!)) : parts[0]
    if (!seen) parts.push({ ...g })
    else {
      seen.docente = joinNames(seen.docente, g.docente)
      seen.lab ??= g.lab
    }
    byDiscipline.set(key, parts)
  }
  // Sem grupos (aula montada fora do conversor), vai como está. Com grupos, sempre pelos grupos: a
  // mesma disciplina escrita com caixa diferente ("CAD APLICADO" e "CAD Aplicado") tem o nome de um grupo só.
  if (!byDiscipline.size) return [{ disciplina: a.lesson.disciplina, docente: a.lesson.docente, lab: a.lab }]
  return [...byDiscipline.values()].flat()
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
  options: {
    escopo: "completo" | "parcial"
    valeAPartirDe?: string
    semestre: SemestreDaImportacao
    /** Os cursos do banco e os que esta importação cria (o serviço os cadastra na mesma transação). */
    cursos: Curso[]
  },
): horario.ImportacaoDoHorario | { error: string } {
  const lessons: horario.AulaImportada[] = []
  for (const schoolClass of classes) {
    if (!schoolClass.courseAcronym) continue
    const course = options.cursos.find((c) => c.sigla === schoolClass.courseAcronym)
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
  return montar(lessons, file, format, { escopo: options.escopo, valeAPartirDe: options.valeAPartirDe, semestre: options.semestre })
}

/** Valida o payload como o serviço validará; o serviço confere de novo antes de escrever. */
export function montar(
  lessons: horario.AulaImportada[],
  file: string,
  format: "pdf" | "planilha",
  options: { escopo: "completo" | "parcial"; valeAPartirDe?: string; semestre: SemestreDaImportacao },
): horario.ImportacaoDoHorario | { error: string } {
  const semester = options.semestre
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
