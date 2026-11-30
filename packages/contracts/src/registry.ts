/**
 * Contratos dos Cadastros (UC03 a UC05, UC07, UC20 a UC22): blocos, salas,
 * indisponibilidade, cursos, turnos e faixas de horário, e disciplinas fora da sala.
 */
import { nivelEnsino, salaTipo } from "@aloca/database/schema"
import { z } from "zod"

import { busca, data, id } from "./common"

const opcional = <T extends z.ZodType>(esquema: T) => esquema.nullish().transform((valor) => valor ?? null)

/** Texto opcional: vazio vira `null`. */
const textoOpcional = z
  .string()
  .trim()
  .nullish()
  .transform((valor) => valor || null)

// ---------------------------------------------------------------------------
// Blocos (UC20)
// ---------------------------------------------------------------------------

export const siglaDoBloco = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2,6}$/, "A sigla deve ter de 2 a 6 letras, sem espaços.")

export const incluirBloco = z.object({
  sigla: siglaDoBloco,
  nome: z.string().trim().min(1, "Diga o nome do bloco."),
})
export const renomearBloco = z.object({ id, nome: z.string().trim().min(1, "Diga o nome do bloco.") })
export const doBloco = z.object({ id })

export interface BlocoDaLista {
  id: number
  sigla: string
  nome: string
  /** Quantas salas o bloco tem. Bloco com sala não se exclui (RN08). */
  salas: number
}

// ---------------------------------------------------------------------------
// Salas (UC21, UC07)
// ---------------------------------------------------------------------------

export const TIPOS_DE_SALA = salaTipo.enumValues
export type TipoDeSala = (typeof TIPOS_DE_SALA)[number]
export const tipoDeSala = z.enum(TIPOS_DE_SALA)

/** Código BLOCO-ANDAR-NÚMERO, com T no térreo (RN06). */
export const CODIGO_DA_SALA = /^[A-Z]{2,6}-(T|\d{1,2})-\d{2,3}$/

/** Andar: 0 é o térreo. */
export const andar = z.number().int().min(0, "O andar vai do térreo (0) ao 20º.").max(20, "O andar vai do térreo (0) ao 20º.")

export const incluirSala = z.object({
  blocoId: id,
  andar,
  numero: z.string().trim().regex(/^\d{1,3}$/, "O número da sala são só algarismos."),
  tipo: tipoDeSala.default("convencional"),
  /** Só para laboratório: como a sala aparece no horário oficial, como "LAB. 1-02 (40)" (RF029). */
  nomeNoHorario: textoOpcional,
})
export type IncluirSala = z.input<typeof incluirSala>

export const alterarSala = z.object({ id, tipo: tipoDeSala, nomeNoHorario: textoOpcional })
export type AlterarSala = z.input<typeof alterarSala>

export const daSala = z.object({ id })

/** Situação que a tela mostra: a indisponibilidade de hoje conta como situação. */
export const SITUACOES_VISIVEIS = ["ativa", "indisponivel", "desativada"] as const
export type SituacaoVisivel = (typeof SITUACOES_VISIVEIS)[number]

export const listarSalas = z
  .object({
    blocoId: id.optional(),
    tipo: tipoDeSala.optional(),
    situacao: z.enum(SITUACOES_VISIVEIS).optional(),
    busca,
  })
  // Sem filtros, todas as salas.
  .prefault({})

export interface Indisponibilidade {
  id: number
  de: string
  ate: string
  motivo: string
}

export interface SalaDaLista {
  id: number
  codigo: string
  bloco: { id: number; sigla: string; nome: string }
  /** 0 é o térreo. */
  andar: number
  tipo: TipoDeSala
  nomeNoHorario: string | null
  situacao: SituacaoVisivel
  /** A indisponibilidade de hoje ou a próxima, se houver. */
  indisponibilidade: Indisponibilidade | null
  /** Cadeiras em condições de uso da última vistoria concluída; `null` é desconhecida (RN09, RN10). */
  capacidade: number | null
  /** Itens com problema na vistoria que deu a capacidade (RN13). */
  defeitos: string[]
  /** Data da última vistoria concluída. */
  ultimaVistoria: string | null
}

export interface ItemDaSala {
  item: string
  totalPresente: number
  comProblema: number
  emCondicoes: number
  problema: string | null
}

export interface SalaDetalhada extends SalaDaLista {
  /** Itens contados na última vistoria concluída. */
  itens: ItemDaSala[]
  observacoes: string | null
  /** A de hoje e as futuras, em ordem. */
  indisponibilidades: Indisponibilidade[]
  /** Turmas que têm a sala como sala de referência nos semestres em preparação ou de trabalho. */
  turmasDeReferencia: string[]
}

// ---------------------------------------------------------------------------
// Indisponibilidade (UC22, RN12)
// ---------------------------------------------------------------------------

const periodo = z
  .object({ salaId: id, de: data, ate: data })
  .refine((p) => p.ate >= p.de, { message: "A data final vem antes da inicial.", path: ["ate"] })

export const previaDaIndisponibilidade = periodo
export const marcarIndisponibilidade = z
  .object({ salaId: id, de: data, ate: data, motivo: z.string().trim().min(1, "Diga o motivo da indisponibilidade.") })
  .refine((p) => p.ate >= p.de, { message: "A data final vem antes da inicial.", path: ["ate"] })
export type MarcarIndisponibilidade = z.input<typeof marcarIndisponibilidade>
export const daIndisponibilidade = z.object({ id })

/** Um uso que a indisponibilidade atinge, com quantas faixas no período. */
export interface UsoAtingido {
  tipo: "aula" | "troca_na_data" | "remanejamento" | "uso_fixo" | "reserva"
  referenciaId: number
  rotulo: string
  faixas: number
}

// ---------------------------------------------------------------------------
// Cursos (UC03)
// ---------------------------------------------------------------------------

export const NIVEIS_DE_ENSINO = nivelEnsino.enumValues
export type NivelDeEnsino = (typeof NIVEIS_DE_ENSINO)[number]

export const ROTULO_DO_NIVEL_DE_ENSINO: Readonly<Record<NivelDeEnsino, string>> = {
  tecnico_integrado: "Técnico integrado",
  subsequente: "Subsequente",
  proeja: "PROEJA",
  superior: "Superior",
}

export const siglaDoCurso = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{2,8}$/, "A sigla deve ter de 2 a 8 letras ou números.")

const dadosDoCurso = {
  nome: z.string().trim().min(1, "Diga o nome do curso."),
  nivel: z.enum(NIVEIS_DE_ENSINO),
  blocoReferenciaId: opcional(id),
}

export const incluirCurso = z.object({ sigla: siglaDoCurso, ...dadosDoCurso })
export type IncluirCurso = z.input<typeof incluirCurso>
/** A sigla não muda: as planilhas e o horário oficial identificam o curso por ela. */
export const alterarCurso = z.object({ id, ...dadosDoCurso })
export type AlterarCurso = z.input<typeof alterarCurso>
export const doCurso = z.object({ id })

export interface CursoDaLista {
  id: number
  sigla: string
  nome: string
  nivel: NivelDeEnsino
  ativo: boolean
  blocoReferencia: { id: number; sigla: string; nome: string } | null
}

// ---------------------------------------------------------------------------
// Turnos e faixas de horário (UC04)
// ---------------------------------------------------------------------------

/** Hora no formato HH:MM. */
export const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use o formato 07:00.")

export const listarTurnos = z.object({ semestreId: id })

/** As faixas de um turno, na ordem das aulas: de 1 a 8, cada uma depois da anterior. */
const faixasDoTurno = z
  .array(z.object({ inicio: hora, fim: hora }))
  .min(1, "O turno precisa de pelo menos uma faixa de horário.")
  .max(8, "O turno tem no máximo 8 faixas de horário.")
  .superRefine((faixas, ctx) => {
    faixas.forEach((faixa, i) => {
      if (faixa.fim <= faixa.inicio) {
        ctx.addIssue({ code: "custom", message: `A ${i + 1}ª aula termina antes de começar.`, path: [i, "fim"] })
      }
      const anterior = faixas[i - 1]
      if (anterior && faixa.inicio < anterior.fim) {
        ctx.addIssue({ code: "custom", message: `A ${i + 1}ª aula começa antes do fim da ${i}ª.`, path: [i, "inicio"] })
      }
    })
  })

/** Faixas padrão de um turno: valem para o semestre de trabalho e os seguintes. */
export const salvarFaixasPadrao = z.object({
  turnoId: z.number().int().min(1),
  faixas: faixasDoTurno,
})
export type SalvarFaixasPadrao = z.input<typeof salvarFaixasPadrao>

export interface FaixaDoTurno {
  id: number
  /** 1 é a 1ª aula do turno. */
  ordem: number
  inicio: string
  fim: string
}

export interface TurnoComFaixas {
  id: number
  nome: string
  faixas: FaixaDoTurno[]
}

// ---------------------------------------------------------------------------
// Disciplinas fora da sala (UC05)
// ---------------------------------------------------------------------------

export const incluirDisciplinaForaDaSala = z.object({ nome: z.string().trim().min(1, "Diga o nome da disciplina.") })
export const daDisciplinaForaDaSala = z.object({ id })

export interface DisciplinaForaDaSala {
  id: number
  nome: string
}

