import { z } from "zod"

import { cursosAtuais } from "@/components/registry/registry-store"
import { SEMESTRE_DE_TRABALHO } from "@/components/semesters/semester-data"
import { semestresAtuais } from "@/components/semesters/semester-store"
import type { AulaImportada } from "@aloca/database/horario"

import type { TurmaConvertida } from "./conversor"

/**
 * O que a tela de importação manda para o banco. O payload é construído no navegador, mas é validado
 * aqui antes de qualquer escrita: `sigla`, `ordem` e horário viram o que o Postgres aceita, e o resto
 * é recusado. Uma rota que grava o que o cliente inventar não é uma porta, é uma janela.
 */
const DIA = z.enum(["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"])
const TURNO = z.enum(["Manhã", "Tarde", "Noite"])
const HORA = /^\d{2}:\d{2}$/

// Os nomes não têm teto de comprimento — no projeto as colunas são `text` e a validação própria é
// "preenchido". Limite inventado rejeita dado real: disciplina do PDF chega a 148 caracteres porque
// célula empilhada junta several nomes. O que tem limite é o que o banco impõe com CHECK.
const texto = z.string().trim().min(1)
const aulaImportada = z.object({
  turma: texto,
  turno: TURNO,
  cursoSigla: z.string().regex(/^[A-Z0-9]{2,8}$/, "Sigla de 2 a 8 caracteres A-Z0-9."),
  cursoNome: texto,
  nivel: z.enum(["Técnico integrado", "Subsequente", "PROEJA", "Superior"]),
  dia: DIA,
  ordem: z.number().int().min(1).max(8),
  inicio: z.string().regex(HORA),
  fim: z.string().regex(HORA),
  disciplina: texto,
  docente: texto.nullable(),
  laboratorio: texto.nullable(),
})

export const payloadDaImportacao = z.object({
  semestreCodigo: z.string().regex(/^\d{4}\.[12]$/),
  semestreInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  semestreFim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  arquivo: z.string().trim().min(1).max(300),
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
        // "Sem laboratório" chega como string vazia em 45 aulas do PDF real e como null em 1131:
        // as duas viram null. Guardar "" no banco é um estado que significa a mesma coisa duas vezes.
        docente: a.aula.docente.trim() || null,
        laboratorio: a.laboratorio?.trim() || null,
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
