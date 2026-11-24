/**
 * Horário oficial: importação do PDF (ou da planilha) e leitura do que está gravado.
 *
 * A importação vale a partir de uma data: o que não mudou fica, o que mudou termina na véspera, e
 * as aulas feitas à mão não são tocadas. Os campos das aulas seguem o que o conversor do PDF produz.
 */
import { z } from "zod"

import { data, id } from "./common"
import { arquivo, type ColunaDaPlanilha } from "./imports"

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
 * (`aula_manual`), ou o próprio PDF põe a mesma disciplina duas vezes na mesma faixa da turma
 * (`choque_no_pdf`, entra a primeira). Disciplinas diferentes na mesma faixa são a turma dividida em
 * grupos, e entram.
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

/**
 * O que a nova versão muda em relação ao que vale na data (RF026, RF027). A aula alterada é a da
 * mesma disciplina da turma que saiu, ligada na ordem do dia e da faixa (fluxo F02).
 */
export const TIPOS_DE_MUDANCA = ["em_conflito", "alterada", "incluida", "removida"] as const
export type TipoDeMudanca = (typeof TIPOS_DE_MUDANCA)[number]

export const ROTULO_DA_MUDANCA: Readonly<Record<TipoDeMudanca, string>> = {
  em_conflito: "Em conflito",
  alterada: "Alterada",
  incluida: "Incluída",
  removida: "Removida",
}

export type MudancaDaVersao = {
  /** `em_conflito`: alterada que ficou sem sala, porque a sala que tinha está ocupada na nova faixa (RF027). */
  tipo: TipoDeMudanca
  turma: { id: number; nome: string }
  disciplina: string
  /** Como era, como "Segunda, 1ª e 2ª aula, LAB. 1-02 (40)". Nulo na incluída. */
  antes: string | null
  /** Como fica. Nulo na removida. */
  depois: string | null
  /** A aula nova, para abrir a turma ou o encaixe. Nula na removida e na prévia, que não grava. */
  aulaId: number | null
}

/** Eventualidade que a nova versão deixa sem ocorrência: vira pendência até ser desfeita (RN57). */
export type EventualidadeSemOcorrencia = {
  id: number
  data: string
  turma: { id: number; nome: string }
  /** Como "Troca de sala na data: Física, 1ª aula". */
  descricao: string
}

export type ResultadoDaImportacao = {
  /** Na prévia, o número que a versão terá. */
  versao: number
  turmas: number
  mantidas: number
  encerradas: number
  novas: number
  /** A data em que a versão passou a valer (aaaa-mm-dd). */
  inicio: string
  pendencias: PendenciaDaImportacao[]
  /** Incluídas, alteradas, em conflito e removidas, na ordem da turma, do dia e da faixa. */
  mudancas: MudancaDaVersao[]
  eventualidadesSemOcorrencia: EventualidadeSemOcorrencia[]
}

/**
 * A prévia da importação (RN43): a mesma entrada, rodada sem gravar. Mostra as mudanças, os
 * conflitos e as aulas que não entram antes da confirmação.
 */
export const previaDaNovaVersao = importarHorarioOficial

// --- Planilha modelo do horário (RF025) ---

const colunaDoHorario = (chave: string, titulo: string, obrigatoria: boolean, instrucao: string, exemplo = ""): ColunaDaPlanilha => ({
  chave,
  titulo,
  obrigatoria,
  instrucao,
  exemplo,
})

/** As colunas da planilha modelo do horário, como no protótipo. Uma linha por aula de cada faixa. */
export const COLUNAS_DA_PLANILHA_DO_HORARIO: readonly ColunaDaPlanilha[] = [
  colunaDoHorario("curso", "Curso", true, "Sigla ou nome do curso cadastrado.", "DS"),
  colunaDoHorario("turma", "Turma", true, "Nome da turma, sem o turno: o ano no técnico, o período no superior.", "914C"),
  colunaDoHorario("turno", "Turno", true, "Manhã, Tarde ou Noite.", "Manhã"),
  colunaDoHorario("dia", "Dia", true, "Segunda a Sábado.", "Segunda"),
  colunaDoHorario("aula", "Aula", true, "Número da faixa de horário no turno: 1 para a 1ª aula.", "1"),
  colunaDoHorario("disciplina", "Disciplina", true, "Nome da disciplina.", "Matemática"),
  colunaDoHorario("docente", "Docente", false, "Nome do docente. Vazio: sem docente.", "Helena Duarte"),
  colunaDoHorario(
    "laboratorio",
    "Laboratório",
    false,
    "Código da sala ou nome do laboratório no horário. Vazio: a aula fica na sala de referência.",
  ),
]

export const planilhaModeloDoHorario = z.object({ semestreId: id })
export const lerPlanilhaDoHorario = z.object({ semestreId: id, arquivo })
export type PedidoDeLeituraDaPlanilha = z.input<typeof lerPlanilhaDoHorario>

export type LinhaDoHorarioComProblema = {
  linha: number
  /** O texto de cada coluna, pela chave. */
  valores: Record<string, string>
  problema: string
}

/**
 * A planilha lida como o leitor do PDF lê: as aulas entram na mesma prévia e na mesma importação
 * (`formato: "planilha"`). As linhas com problema ficam de fora, com o motivo.
 */
export type LeituraDaPlanilhaDoHorario = {
  lessons: AulaImportada[]
  problemas: LinhaDoHorarioComProblema[]
  /** Linhas preenchidas na aba Dados. */
  linhas: number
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
