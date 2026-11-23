/**
 * Horário oficial: importação do PDF (ou da planilha) e leitura do que está gravado.
 *
 * A importação vale a partir de uma data: o que não mudou fica, o que mudou termina na véspera, e
 * as aulas feitas à mão não são tocadas. Os campos das aulas seguem o que o conversor do PDF produz.
 */
import { z } from "zod"

import { data } from "./common"

const DIA = z.enum(["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"])
const TURNO = z.enum(["Manhã", "Tarde", "Noite"])
/** Hora do relógio, "07:00" a "23:59": "99:99" falharia só na coluna time do banco. */
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

// Os nomes não têm teto de comprimento — as colunas são `text` e a validação do projeto é
// "preenchido". Disciplina do PDF chega a 148 caracteres porque célula empilhada junta nomes.
const texto = z.string().trim().min(1)

export const aulaImportada = z.object({
  /** Código da turma como o PDF escreve, sem turno ("211C"). */
  schoolClass: texto,
  turno: TURNO,
  courseAcronym: z.string().regex(/^[A-Z0-9]{2,8}$/, "Sigla de 2 a 8 caracteres A-Z0-9."),
  courseName: texto,
  nivel: z.enum(["Técnico integrado", "Subsequente", "PROEJA", "Superior"]),
  dia: DIA,
  /** Ordem da faixa dentro do turno (1..8). */
  order: z.number().int().min(1).max(8),
  inicio: z.string().regex(HORA),
  fim: z.string().regex(HORA),
  disciplina: texto,
  docente: texto.nullable(),
  /** Sem laboratório é `null`: string vazia significaria a mesma coisa duas vezes. */
  lab: texto.nullable(),
})
export type AulaImportada = z.output<typeof aulaImportada>

export const importarHorarioOficial = z.object({
  semesterCode: z.string().regex(/^\d{4}\.[12]$/),
  semesterStart: data,
  semesterEnd: data,
  arquivo: z.string().trim().min(1).max(300),
  formato: z.enum(["pdf", "planilha"]),
  /** A partir de quando a versão vale; sem ela, o mínimo permitido. */
  valeAPartirDe: data.optional(),
  /** `completo`: o PDF é o horário inteiro do semestre. `parcial`: só as turmas enviadas. */
  escopo: z.enum(["completo", "parcial"]),
  lessons: z.array(aulaImportada).min(1).max(20_000),
})
export type ImportacaoDoHorario = z.input<typeof importarHorarioOficial>

/**
 * Aula do PDF que não entrou: a turma tem aula feita à mão naquele horário ou disciplina
 * (`aula_manual`), ou o próprio PDF põe duas aulas na mesma faixa da turma (`choque_no_pdf`,
 * entra a primeira).
 */
export type PendenciaDaImportacao = {
  /** Nome da turma no banco ("211C Manhã"). */
  turma: string
  disciplina: string
  dia: string
  /** Ordens das faixas. */
  faixas: number[]
  motivo: "aula_manual" | "choque_no_pdf"
  /** A aula feita à mão que barrou a do PDF; nula no choque dentro do próprio PDF. */
  aulaManualId: number | null
}

export type ResultadoDaImportacao = {
  versao: number
  turmas: number
  mantidas: number
  encerradas: number
  novas: number
  /** A data em que a versão passou a valer (aaaa-mm-dd). */
  inicio: string
  pendencias: PendenciaDaImportacao[]
}

const semestre = z.object({ semestre: z.string().regex(/^\d{4}\.[12]$/) })
export const lerHorarioOficial = semestre
export const listarVersoesDoHorario = semestre

export type AulaDoBanco = {
  schoolClass: string
  turno: string
  courseAcronym: string
  courseName: string
  nivel: string
  dia: string
  order: number
  inicio: string
  fim: string
  disciplina: string
  docente: string | null
  lab: string | null
}

export type HorarioDoBanco = {
  semester: string
  versao: number | null
  arquivo: string | null
  importedAt: string | null
  classes: { codigo: string; turno: string; courseAcronym: string; courseName: string; nivel: string }[]
  lessons: AulaDoBanco[]
}

export type VersaoDoHorario = {
  versionNumber: number
  arquivo: string
  formato: "pdf" | "planilha"
  em: string
  por: string
}
