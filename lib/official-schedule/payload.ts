import { z } from "zod"

import { cursosAtuais } from "@/components/registry/registry-store"
import { SEMESTRE_DE_TRABALHO } from "@/components/semesters/semester-data"
import { semestresAtuais } from "@/components/semesters/semester-store"
import type { ImportedLesson } from "@/packages/database/src/schedule"

import type { ConvertedClass } from "../official-schedule/converter"

/**
 * O que a tela de importação manda para o banco. O payload é construído no navegador, mas é validado
 * aqui antes de qualquer escrita: `sigla`, `ordem` e horário viram o que o Postgres aceita, e o resto
 * é recusado. Uma rota que grava o que o cliente inventar não é uma porta, é uma janela.
 */
const DAY = z.enum(["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"])
const SHIFT = z.enum(["Manhã", "Tarde", "Noite"])
const TIME = /^\d{2}:\d{2}$/

// Os nomes não têm teto de comprimento — no projeto as colunas são `text` e a validação própria é
// "preenchido". Limite inventado rejeita dado real: disciplina do PDF chega a 148 caracteres porque
// célula empilhada junta several nomes. O que tem limite é o que o banco impõe com CHECK.
const text = z.string().trim().min(1)
const importedLesson = z.object({
  schoolClass: text,
  turno: SHIFT,
  courseAcronym: z.string().regex(/^[A-Z0-9]{2,8}$/, "Sigla de 2 a 8 caracteres A-Z0-9."),
  courseName: text,
  nivel: z.enum(["Técnico integrado", "Subsequente", "PROEJA", "Superior"]),
  dia: DAY,
  order: z.number().int().min(1).max(8),
  inicio: z.string().regex(TIME),
  fim: z.string().regex(TIME),
  disciplina: text,
  docente: text.nullable(),
  lab: text.nullable(),
})

export const importPayload = z.object({
  semesterCode: z.string().regex(/^\d{4}\.[12]$/),
  semesterStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  semesterEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  arquivo: z.string().trim().min(1).max(300),
  formato: z.enum(["pdf", "planilha"]),
  lessons: z.array(importedLesson).min(1).max(20_000),
})

export type ImportPayload = z.infer<typeof importPayload>

/**
 * Monta o payload a partir das turmas convertidas. Turma sem curso no cadastro fica de fora: no banco
 * não existe aula de curso que não existe.
 */
export function classesPayload(
  classes: ConvertedClass[],
  file: string,
  format: "pdf" | "planilha",
): ImportPayload | { error: string } {
  const semester = semestresAtuais().find((s) => s.codigo === SEMESTRE_DE_TRABALHO)
  if (!semester) return { error: `Semestre ${SEMESTRE_DE_TRABALHO} não está cadastrado.` }

  const lessons: ImportedLesson[] = []
  for (const schoolClass of classes) {
    if (!schoolClass.courseAcronym) continue
    const course = cursosAtuais().find((c) => c.sigla === schoolClass.courseAcronym)
    if (!course) continue
    for (const a of schoolClass.lessons) {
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
        disciplina: a.lesson.disciplina,
        // "Sem laboratório" chega como string vazia em 45 aulas do PDF real e como null em 1131:
        // as duas viram null. Guardar "" no banco é um estado que significa a mesma coisa duas vezes.
        docente: a.lesson.docente.trim() || null,
        lab: a.lab?.trim() || null,
      })
    }
  }
  if (!lessons.length) return { error: "Nenhuma aula com curso cadastrado para gravar." }

  const result = importPayload.safeParse({
    semesterCode: semester.codigo,
    semesterStart: semester.inicio,
    semesterEnd: semester.fim,
    arquivo: file,
    formato: format,
    lessons: lessons,
  })
  return result.success
    ? result.data
    : { error: `Payload rejeitado: ${result.error.issues[0]?.message ?? "formato inválido"}` }
}
