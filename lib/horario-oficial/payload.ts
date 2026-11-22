import { z } from "zod"

import { cursosAtuais } from "@/components/registry/registry-store"
import { SEMESTRE_DE_TRABALHO } from "@/components/semesters/semester-data"
import { semestresAtuais } from "@/components/semesters/semester-store"
import type { AulaImportada } from "@aloca/banco/horario"

import type { TurmaConvertida } from "./conversor"

/**
 * O que a tela de importação manda para o banco. O payload é construído no navegador, mas é validado
 * aqui antes de qualquer escrita: `sigla`, `ordem` e horário viram o que o Postgres aceita, e o resto
 * é recusado. Uma rota que grava o que o cliente inventar não é uma porta, é uma janela.
 */
const DIA = z.enum(["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"])
const TURNO = z.enum(["Manhã", "Tarde", "Noite"])
const HORA = /^\d{2}:\d{2}$/

const aulaImportada = z.object({
  turma: z.string().min(1).max(60),
  turno: TURNO,
  cursoSigla: z.string().regex(/^[A-Z0-9]{2,8}$/),
  cursoNome: z.string().min(1).max(120),
  nivel: z.enum(["Técnico integrado", "Subsequente", "PROEJA", "Superior"]),
  dia: DIA,
  ordem: z.number().int().min(1).max(8),
  inicio: z.string().regex(HORA),
  fim: z.string().regex(HORA),
  disciplina: z.string().min(1).max(120),
  docente: z.string().max(160).nullable(),
  laboratorio: z.string().max(120).nullable(),
})

export const payloadDaImportacao = z.object({
  semestreCodigo: z.string().regex(/^\d{4}\.[12]$/),
  semestreInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  semestreFim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  arquivo: z.string().min(1).max(200),
  formato: z.enum(["pdf", "planilha"]),
  aulas: z.array(aulaImportada).min(1).max(20_000),
})

export type PayloadImportacao = z.infer<typeof payloadDaImportacao>

/**
 * Monta o payload a partir das turmas convertidas. Turma sem curso no cadastro fica de fora: no banco
 * não existe aula de curso que não existe.
 */
export function payloadDasTurmas(
  turmas: TurmaConvertida[],
  arquivo: string,
  formato: "pdf" | "planilha",
): PayloadImportacao | { erro: string } {
  const semestre = semestresAtuais().find((s) => s.codigo === SEMESTRE_DE_TRABALHO)
  if (!semestre) return { erro: `Semestre ${SEMESTRE_DE_TRABALHO} não está cadastrado.` }

  const aulas: AulaImportada[] = []
  for (const turma of turmas) {
    if (!turma.cursoSigla) continue
    const curso = cursosAtuais().find((c) => c.sigla === turma.cursoSigla)
    if (!curso) continue
    for (const a of turma.aulas) {
      aulas.push({
        turma: turma.codigo,
        turno: turma.turno ?? a.aula.turno,
        cursoSigla: curso.sigla,
        cursoNome: curso.nome,
        nivel: curso.nivel,
        dia: a.aula.dia,
        ordem: a.aula.faixa,
        inicio: a.horario.inicio,
        fim: a.horario.fim,
        disciplina: a.aula.disciplina,
        docente: a.aula.docente || null,
        laboratorio: a.laboratorio,
      })
    }
  }
  if (!aulas.length) return { erro: "Nenhuma aula com curso cadastrado para gravar." }

  const resultado = payloadDaImportacao.safeParse({
    semestreCodigo: semestre.codigo,
    semestreInicio: semestre.inicio,
    semestreFim: semestre.fim,
    arquivo,
    formato,
    aulas,
  })
  return resultado.success
    ? resultado.data
    : { erro: `Payload rejeitado: ${resultado.error.issues[0]?.message ?? "formato inválido"}` }
}
