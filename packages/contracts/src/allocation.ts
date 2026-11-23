/**
 * Contratos da Alocação, parte 1 (UC09, UC10, UC17, UC18; RF028, RF031 a RF036;
 * RN07, RN14 a RN17, RN19, RN24, RN32, RN33): turmas, disciplinas da turma,
 * aulas, estimativa de alunos, usos fixos e destinações.
 */
import { origemSala } from "@aloca/database/schema"
import { z } from "zod"

import { busca, data, id } from "./common"

const textoOpcional = z
  .string()
  .trim()
  .nullish()
  .transform((valor) => valor || null)

const quantidadePositiva = z.number().int().positive("Informe um número maior que zero.")

/** 1 é segunda-feira; 6, sábado. */
export const diaDaSemana = z.number().int().min(1, "Escolha um dia de segunda a sábado.").max(6, "Escolha um dia de segunda a sábado.")

export const ROTULO_DO_DIA: Readonly<Record<number, string>> = {
  1: "segunda-feira",
  2: "terça-feira",
  3: "quarta-feira",
  4: "quinta-feira",
  5: "sexta-feira",
  6: "sábado",
}

export const ORIGENS_DA_SALA = origemSala.enumValues
export type OrigemDaSala = (typeof ORIGENS_DA_SALA)[number]

export const ROTULO_DA_ORIGEM: Readonly<Record<OrigemDaSala, string>> = {
  sala_referencia: "Sala de referência da turma",
  ajuste_disciplina: "Ajuste da disciplina",
  horario_oficial: "Laboratório do horário oficial",
  encaixe: "Encaixe",
}

// ---------------------------------------------------------------------------
// Turmas (UC09, RF028, RN07)
// ---------------------------------------------------------------------------

/** Situação da turma na lista, como no protótipo. */
export const SITUACOES_DA_TURMA = ["sem_sala", "sem_estimativa", "acima_da_capacidade", "sobra_de_cadeiras", "alocada"] as const
export type SituacaoDaTurma = (typeof SITUACOES_DA_TURMA)[number]

export const ROTULO_DA_SITUACAO_DA_TURMA: Readonly<Record<SituacaoDaTurma, string>> = {
  sem_sala: "Sem sala",
  sem_estimativa: "Sem estimativa de alunos",
  acima_da_capacidade: "Acima da capacidade",
  sobra_de_cadeiras: "Sobra de cadeiras",
  alocada: "Alocada",
}

export const listarTurmas = z.object({
  semestreId: id,
  cursoId: id.optional(),
  turnoId: z.number().int().min(1).optional(),
  situacao: z.enum(SITUACOES_DA_TURMA).optional(),
  busca,
})
export type FiltrosDasTurmas = z.input<typeof listarTurmas>

const nomeDaTurma = z.string().trim().min(1, "Diga o nome da turma.")

export const incluirTurma = z
  .object({
    semestreId: id,
    cursoId: id,
    turnoId: z.number().int().min(1),
    nome: nomeDaTurma,
    /** Turma de ingresso: a estimativa é o número de vagas ofertadas (RN14). */
    deIngresso: z.boolean().default(false),
    vagasOfertadas: quantidadePositiva.nullish().transform((valor) => valor ?? null),
    reoferta: z.boolean().default(false),
  })
  .refine((t) => !t.deIngresso || t.vagasOfertadas !== null, {
    message: "Informe as vagas ofertadas da turma de ingresso.",
    path: ["vagasOfertadas"],
  })
export type IncluirTurma = z.input<typeof incluirTurma>

/** O turno não muda depois de criada: as aulas e a sala de referência são do turno. */
export const alterarTurma = z.object({ id, nome: nomeDaTurma, cursoId: id, reoferta: z.boolean() })
export type AlterarTurma = z.input<typeof alterarTurma>

export const daTurma = z.object({ id })

export interface SalaResumida {
  id: number
  codigo: string
  capacidade: number | null
}

export interface TurmaDaLista {
  id: number
  nome: string
  curso: { id: number; sigla: string; nome: string }
  turno: { id: number; nome: string }
  origemCadastro: "horario_oficial" | "manual"
  deIngresso: boolean
  reoferta: boolean
  estimativaAlunos: number | null
  /** A maior entre a estimativa e as quantidades das disciplinas (RN16); `null` é desconhecida (RN17). */
  quantidadeConsiderada: number | null
  salaReferencia: SalaResumida | null
  situacao: SituacaoDaTurma
  /**
   * Aulas que ainda valem e não têm sala, inclusive as de contraturno (vão para
   * os encaixes), fora as de laboratório e as de disciplina fora da sala.
   */
  aulasSemSala: number
}

export interface FaixaDaAula {
  id: number
  ordem: number
  turno: string
  inicio: string
  fim: string
}

export interface AulaDaTurma {
  id: number
  diaSemana: number
  faixas: FaixaDaAula[]
  /** Laboratório indicado no horário oficial (RN32). */
  laboratorioNoHorario: string | null
  /** A aula não usa a sala de referência: laboratório ou disciplina fora da sala (RN32). */
  foraDaSala: "laboratorio" | "disciplina_fora_da_sala" | null
  /** A sala da aula hoje (ou no início da aula, se ela ainda não começou), com a origem (RF039). */
  sala: { id: number; codigo: string; origem: OrigemDaSala } | null
  vigenteDesde: string
  vigenteAte: string | null
}

export interface DisciplinaDaTurma {
  id: number
  disciplina: { id: number; nome: string }
  docentes: string[]
  /** Prevalece sobre a estimativa da turma nas aulas desta disciplina (RN15). */
  quantidadeAlunos: number | null
  aulas: AulaDaTurma[]
}

export interface TurmaDetalhada extends TurmaDaLista {
  semestre: { id: number; codigo: string }
  vagasOfertadas: number | null
  turmaOrigem: { id: number; nome: string; semestre: string; salaReferencia: string | null } | null
  aprovadosTurmaOrigem: number | null
  repetentesNoAno: number | null
  /** Quando a estimativa mudou pela última vez (RF031). */
  estimativaAlteradaEm: string | null
  disciplinas: DisciplinaDaTurma[]
}

// ---------------------------------------------------------------------------
// Estimativa de alunos (UC10; RF031 a RF034; RN14)
// ---------------------------------------------------------------------------

export const registrarEstimativa = z.discriminatedUnion("modo", [
  /** Técnico: aprovados da turma de origem mais os repetentes no ano. */
  z.object({
    modo: z.literal("origem"),
    turmaId: id,
    turmaOrigemId: id.nullish().transform((valor) => valor ?? null),
    aprovados: z.number().int().min(0, "Não pode ser negativo."),
    repetentes: z.number().int().min(0, "Não pode ser negativo.").default(0),
  }),
  /** Turma de ingresso: as vagas ofertadas. */
  z.object({ modo: z.literal("ingresso"), turmaId: id, vagas: quantidadePositiva }),
  /** Superior e casos sem origem: o número informado. */
  z.object({ modo: z.literal("direta"), turmaId: id, alunos: quantidadePositiva }),
])
export type RegistrarEstimativa = z.input<typeof registrarEstimativa>

export const turmasDeOrigem = z.object({ turmaId: id })

export interface TurmaDeOrigemPossivel {
  id: number
  nome: string
  semestre: string
  turno: string
  salaReferencia: string | null
}

// ---------------------------------------------------------------------------
// Disciplinas da turma (UC09, RF035, RF041)
// ---------------------------------------------------------------------------

const docentes = z
  .array(z.string().trim().min(1))
  .default([])
  .transform((nomes) => [...new Set(nomes)])

export const incluirDisciplina = z.object({
  turmaId: id,
  nome: z.string().trim().min(1, "Diga o nome da disciplina."),
  docentes,
  quantidadeAlunos: quantidadePositiva.nullish().transform((valor) => valor ?? null),
})
export type IncluirDisciplina = z.input<typeof incluirDisciplina>

export const alterarDisciplina = z.object({
  id,
  nome: z.string().trim().min(1, "Diga o nome da disciplina."),
  docentes,
  quantidadeAlunos: quantidadePositiva.nullish().transform((valor) => valor ?? null),
})
export type AlterarDisciplina = z.input<typeof alterarDisciplina>

export const daDisciplina = z.object({ id })

// ---------------------------------------------------------------------------
// Aulas (UC09, RF028; RN19, RN24, RN32)
// ---------------------------------------------------------------------------

const faixaIds = z
  .array(id)
  .min(1, "Marque ao menos uma faixa de horário.")
  .transform((ids) => [...new Set(ids)])

export const incluirAula = z.object({
  disciplinaTurmaId: id,
  diaSemana: diaDaSemana,
  faixaIds,
  laboratorioNoHorario: textoOpcional,
  /** Desde quando a aula vale. Sem ela, desde o início do semestre, ou de hoje no semestre de trabalho. */
  aPartirDe: data.optional(),
})
export type IncluirAula = z.input<typeof incluirAula>

export const alterarAula = z.object({ id, diaSemana: diaDaSemana, faixaIds })
export type AlterarAula = z.input<typeof alterarAula>

export const daAula = z.object({ id })

/** Por que a aula ficou sem sala ao ser gravada (RN24). */
export type MotivoSemSala = "contraturno" | "sala_ocupada" | "turma_sem_sala"

export interface AulaGravada {
  aula: AulaDaTurma
  /** Por que a aula ficou sem sala; `null` quando recebeu a sala de referência ou não usa sala de referência. */
  motivoSemSala: MotivoSemSala | null
}

export const ROTULO_DO_MOTIVO_SEM_SALA: Readonly<Record<MotivoSemSala, string>> = {
  contraturno: "Contraturno",
  sala_ocupada: "Sala de referência ocupada",
  turma_sem_sala: "Turma sem sala de referência",
}

// ---------------------------------------------------------------------------
// Usos fixos e destinações (UC17, UC18; RN33)
// ---------------------------------------------------------------------------

export const doSemestre = z.object({ semestreId: id })

export const registrarUsoFixo = z.object({
  semestreId: id,
  salaId: id,
  turnoId: z.number().int().min(1),
  atividade: z.string().trim().min(1, "Diga a atividade, como Monitoria de Matemática."),
})
export type RegistrarUsoFixo = z.input<typeof registrarUsoFixo>

export const destinarSala = z.object({ semestreId: id, salaId: id, turnoId: z.number().int().min(1), cursoId: id })
export type DestinarSala = z.input<typeof destinarSala>

export const doRegistro = z.object({ id })

export interface UsoFixo {
  id: number
  sala: { id: number; codigo: string }
  turno: { id: number; nome: string }
  atividade: string
}

export interface Destinacao {
  id: number
  sala: { id: number; codigo: string }
  turno: { id: number; nome: string }
  curso: { id: number; sigla: string; nome: string }
}
