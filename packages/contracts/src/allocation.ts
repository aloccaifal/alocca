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

/**
 * A turma dividida em grupos tem, na mesma faixa, uma disciplina em cada grupo (como no PDF do
 * horário). Pôr uma aula na faixa de outra disciplina da turma pede essa confirmação; a mesma
 * disciplina duas vezes na faixa nunca é aceita.
 */
const confirmarTurmaDividida = z.boolean().default(false)

export const incluirAula = z.object({
  disciplinaTurmaId: id,
  diaSemana: diaDaSemana,
  faixaIds,
  laboratorioNoHorario: textoOpcional,
  /** Desde quando a aula vale. Sem ela, desde o início do semestre, ou de hoje no semestre de trabalho. */
  aPartirDe: data.optional(),
  confirmarTurmaDividida,
})
export type IncluirAula = z.input<typeof incluirAula>

export const alterarAula = z.object({
  id,
  diaSemana: diaDaSemana,
  faixaIds,
  /** O laboratório no horário (RF023). Sem ele, a aula fica com o que tem; vazio, sai do laboratório. */
  laboratorioNoHorario: textoOpcional.optional(),
  confirmarTurmaDividida,
})
export type AlterarAula = z.input<typeof alterarAula>

export const daAula = z.object({ id })

/** A aula passa a ser de outra disciplina da turma, no dia e nas faixas dados (a antiga termina). */
export const trocarDisciplinaDaAula = z.object({
  id,
  disciplinaTurmaId: id,
  diaSemana: diaDaSemana,
  faixaIds,
  /** O laboratório no horário (RF023), como em `alterarAula`. Sem ele, a aula fica com o que tem. */
  laboratorioNoHorario: textoOpcional.optional(),
  confirmarTurmaDividida,
})
export type TrocarDisciplinaDaAula = z.input<typeof trocarDisciplinaDaAula>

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

// ===========================================================================
// Parte 2: sugestões, sala de referência, ajuste, troca, encaixe e pendências
// (UC11 a UC16, UC19; RF036, RF037, RF043 a RF053, RF086, RF087;
// RN18 a RN26, RN28 a RN31, RN56)
// ===========================================================================

/** Filtros das sugestões e das salas para encaixe (RF045). */
export const filtrosDeSala = z
  .object({
    blocoId: id.optional(),
    capacidadeMinima: z.number().int().positive().optional(),
    /** Itens de vistoria que precisam estar funcionando, como "Projetor". */
    itens: z.array(z.string().trim().min(1)).default([]),
  })
  .prefault({})
export type FiltrosDeSala = z.input<typeof filtrosDeSala>

export const sugestoesDeSala = z.object({
  turmaId: id,
  /** Para a troca: as faixas contam a partir desta data (RN23). */
  aPartirDe: data.optional(),
  filtros: filtrosDeSala,
})
export type PedidoDeSugestoes = z.input<typeof sugestoesDeSala>

/** Uma sala avaliada para a turma ou para a aula, com o motivo da posição (RF044). */
export interface SalaCandidata {
  sala: { id: number; codigo: string; bloco: { id: number; sigla: string }; tipo: "convencional" | "laboratorio"; capacidade: number | null }
  /** Aulas (ou faixas, no encaixe) livres na sala, de quantas. */
  livres: number
  total: number
  doBloco: boolean
  cabe: boolean
  sobra: boolean
  /** Destinada ao curso da turma no turno. */
  destinada: boolean
  /** A sala que a turma, ou a turma de origem, usou no semestre anterior (RF047). */
  anterior: boolean
  defeitos: string[]
  /** Por que a sala não entra nas sugestões (RN30); vazio quando entra. */
  impedimentos: string[]
  /** As razões da posição, na ordem dos critérios (RN29). */
  motivo: string[]
}

export interface Sugestoes {
  /** A quantidade que a sala precisa comportar (RN16); `null` é desconhecida (RN17). */
  quantidadeConsiderada: number | null
  /** A disciplina que define o pico, quando é maior que a estimativa da turma (RF036). */
  picoDefinidoPor: string | null
  /** Quantas aulas da turma usam a sala de referência. */
  aulasNaSala: number
  sugestoes: SalaCandidata[]
  /** As salas que não podem ser sugeridas, com os impedimentos (RN30). */
  foraDasSugestoes: SalaCandidata[]
  /** O que a pessoa precisa saber da lista, como o curso sem bloco de referência (RF007). */
  avisos: string[]
}

export const definirSalaDeReferencia = z.object({
  turmaId: id,
  salaId: id,
  aPartirDe: data.optional(),
  /** Confirmação explícita quando a quantidade passa da capacidade ou é desconhecida (RN25). */
  confirmarCapacidade: z.boolean().default(false),
})
export type DefinirSalaDeReferencia = z.input<typeof definirSalaDeReferencia>

/** A troca pede a data: antes dela, vale a sala antiga (RN23). */
export const trocarSala = definirSalaDeReferencia.extend({ aPartirDe: data })
export type TrocarSala = z.input<typeof trocarSala>

export const ajustarSalaDaDisciplina = z.object({
  disciplinaTurmaId: id,
  /** A sala da disciplina; `null` volta às salas da turma. */
  salaId: id.nullable(),
  aPartirDe: data.optional(),
  confirmarCapacidade: z.boolean().default(false),
})
export type AjustarSalaDaDisciplina = z.input<typeof ajustarSalaDaDisciplina>

/** As salas para o ajuste da disciplina, na ordem das sugestões (RF043, RN29). Não grava nada. */
export const salasParaAjuste = z.object({
  disciplinaTurmaId: id,
  /** As aulas contam a partir desta data, como no ajuste (RN23). */
  aPartirDe: data.optional(),
})
export type SalasParaAjuste = z.input<typeof salasParaAjuste>

/** Uma aula, como a tela a mostra: "segunda-feira, 1ª e 2ª aulas da manhã". */
export interface AulaResumida {
  id: number
  disciplina: string
  quando: string
}

export interface UsoQueImpede {
  data: string
  tipo: "aula" | "troca_na_data" | "remanejamento" | "uso_fixo" | "indisponivel" | "reserva"
}

export interface CapacidadeNaPrevia {
  quantidade: number | null
  capacidade: number | null
  situacao: "cabe" | "acima" | "desconhecida"
}

/** O que a gravação faria, sem gravar (RN18, RNF007). */
export interface PreviaDaSala {
  sala: SalaResumida | null
  salaAnterior: SalaResumida | null
  /** A partir de quando a mudança vale. */
  desde: string
  /** Aulas que recebem a sala. */
  recebem: AulaResumida[]
  /** Aulas que ficam sem sala por conflito, com os usos que impedem (RN24). */
  semSala: (AulaResumida & { conflitos: UsoQueImpede[] })[]
  /** Aulas que continuam onde estão: ajuste, encaixe ou laboratório (RN20). */
  mantidas: (AulaResumida & { sala: string; origem: OrigemDaSala })[]
  capacidade: CapacidadeNaPrevia
  /** Pede `confirmarCapacidade` para gravar (RN25). */
  precisaConfirmar: boolean
  avisos: string[]
  /** A turma de mesmo nome no outro semestre do ano letivo, que recebe a mesma sala (RN22). */
  tambemEm: { turmaId: number; turma: string; semestre: string } | null
}

export interface SalaGravada {
  turma: TurmaDetalhada
  semSala: AulaResumida[]
  tambemEm: PreviaDaSala["tambemEm"]
}

// Encaixe (UC15, RF053)

export const aulasSemSala = z.object({
  semestreId: id,
  /** Inclui as aulas que já receberam encaixe, com a sala delas, para a tela poder soltá-las. */
  incluirEncaixadas: z.boolean().default(false),
})
export type PedidoDeAulasSemSala = z.input<typeof aulasSemSala>

export interface AulaSemSala {
  aula: AulaResumida & { turnoId: number }
  turma: { id: number; nome: string }
  curso: { sigla: string; nome: string }
  quantidade: number | null
  motivo: MotivoSemSala
  /** A sala do encaixe, quando a aula já foi encaixada; nula na aula que está sem sala. */
  encaixadaNa: { id: number; codigo: string } | null
}

export const salasParaEncaixe = z.object({ aulaId: id, aPartirDe: data.optional(), filtros: filtrosDeSala })
export type PedidoDeSalasParaEncaixe = z.input<typeof salasParaEncaixe>

export interface SalasParaEncaixe {
  quantidade: number | null
  salas: SalaCandidata[]
  /** Como nas sugestões da sala de referência: o curso sem bloco de referência (RF007). */
  avisos: string[]
}

export const encaixarAula = z.object({
  aulaId: id,
  salaId: id,
  aPartirDe: data.optional(),
  confirmarCapacidade: z.boolean().default(false),
})
export type EncaixarAula = z.input<typeof encaixarAula>

export const soltarAula = z.object({ aulaId: id, aPartirDe: data.optional() })

// Pendências (UC19, RF027, RF037, RF051)

/**
 * `laboratorio_sem_sala`: a aula de laboratório sem a sala de um dos laboratórios dela, porque o nome
 * do horário ainda não foi associado a uma sala em Cadastros ou porque o laboratório está ocupado.
 *
 * `conflito_nova_versao`: a aula que uma nova versão do horário alterou ficou sem sala, porque a
 * sala que ela tinha está ocupada na nova faixa (RF027). É a aula sem sala com esse motivo.
 */
export const TIPOS_DE_PENDENCIA = [
  "turma_sem_sala",
  "acima_da_capacidade",
  "aula_sem_sala",
  "laboratorio_sem_sala",
  "conflito_nova_versao",
  "sem_estimativa",
  "eventualidade_sem_ocorrencia",
] as const
export type TipoDePendencia = (typeof TIPOS_DE_PENDENCIA)[number]

export const ROTULO_DA_PENDENCIA: Readonly<Record<TipoDePendencia, string>> = {
  turma_sem_sala: "Turma sem sala",
  acima_da_capacidade: "Acima da capacidade",
  aula_sem_sala: "Aula sem sala",
  laboratorio_sem_sala: "Laboratório sem sala",
  conflito_nova_versao: "Conflito com a nova versão do horário",
  sem_estimativa: "Sem estimativa de alunos",
  eventualidade_sem_ocorrencia: "Eventualidade sem ocorrência",
}

export const pendencias = z.object({ semestreId: id })

export interface Pendencia {
  tipo: TipoDePendencia
  turma: { id: number; nome: string }
  curso: { sigla: string; nome: string }
  turno: string
  detalhe: string
  /** A aula, nas pendências de aula sem sala e de conflito com a nova versão. */
  aulaId: number | null
  /** A eventualidade e a data dela, na eventualidade sem ocorrência (RN57), para abrir a agenda. */
  eventualidade: { id: number; data: string } | null
}

// Limite da sobra de cadeiras (RF052, RN26)

/**
 * A turma tem sobra de cadeiras quando a quantidade de alunos considerada fica abaixo deste
 * percentual da capacidade da sala. Vale para todo o sistema (`configuracao`).
 */
export const alterarLimiteDaSobra = z.object({
  percentual: z.number().int("Use um número inteiro.").min(10, "Use um valor de 10 a 90.").max(90, "Use um valor de 10 a 90."),
})
export type AlterarLimiteDaSobra = z.input<typeof alterarLimiteDaSobra>

export interface LimiteDaSobra {
  /** Percentual da capacidade, de 10 a 90. */
  percentual: number
}
