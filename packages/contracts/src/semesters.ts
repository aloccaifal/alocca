/**
 * Contratos dos Semestres (UC01, UC02, UC45; RN01 a RN05, RN36; RF060, RF061).
 *
 * Só um semestre por vez é o semestre de trabalho; os outros estão em
 * preparação ou encerrados (decisão 19 do domínio).
 */
import { semestreSituacao } from "@aloca/database/schema"
import { z } from "zod"

import { data, id } from "./common"

export const SITUACOES = semestreSituacao.enumValues
export type Situacao = (typeof SITUACOES)[number]

export const ROTULO_DA_SITUACAO: Readonly<Record<Situacao, string>> = {
  em_preparacao: "Em preparação",
  de_trabalho: "Semestre de trabalho",
  encerrado: "Encerrado",
}

/** Código no formato 2026.1 ou 2026.2. */
export const codigo = z.string().trim().regex(/^\d{4}\.[12]$/, "O semestre se escreve como 2026.1 ou 2026.2.")

/** Posição do semestre na sequência: 2026.1 vem logo depois de 2025.2. */
export function indiceDoSemestre(codigoDoSemestre: string): number {
  if (!/^\d{4}\.[12]$/.test(codigoDoSemestre)) return Number.NaN
  const [ano, metade] = codigoDoSemestre.split(".").map(Number)
  return ano * 2 + metade
}

const datas = {
  inicio: data,
  fim: data,
}
const fimDepoisDoInicio = (s: { inicio: string; fim: string }) => s.fim > s.inicio
const mensagemDoFim = { message: "Informe um término posterior ao início.", path: ["fim"] }

export const incluirSemestre = z
  .object({
    codigo,
    ...datas,
    /** O outro semestre do ano letivo do técnico: o anterior ou o seguinte, ainda sem ano letivo. */
    parId: id.nullish().transform((valor) => valor ?? null),
  })
  .refine(fimDepoisDoInicio, mensagemDoFim)
export type IncluirSemestre = z.input<typeof incluirSemestre>

export const alterarSemestre = z.object({ id, ...datas }).refine(fimDepoisDoInicio, mensagemDoFim)
export type AlterarSemestre = z.input<typeof alterarSemestre>

export const doSemestre = z.object({ id })

export const formarAnoLetivo = z.object({ semestreId: id, outroSemestreId: id })

export interface SemestreDaLista {
  id: number
  codigo: string
  inicio: string
  fim: string
  situacao: Situacao
  /** O ano letivo do técnico, como "2026.1/2026.2", e o outro semestre dele. */
  anoLetivo: { id: number; nome: string; outroSemestreId: number } | null
  /** Quando a herança do semestre anterior foi aplicada (RF060). */
  herancaAplicadaEm: string | null
  /** Por que o semestre não pode ser excluído; `null` quando pode. */
  motivoParaNaoExcluir: string | null
}

// ---------------------------------------------------------------------------
// Dias sem aula (RN36)
// ---------------------------------------------------------------------------

export const listarDiasSemAula = z.object({ semestreId: id })
export const marcarDiaSemAula = z.object({
  data,
  motivo: z.string().trim().min(1, "Diga o motivo do dia sem aula."),
})
export type MarcarDiaSemAula = z.input<typeof marcarDiaSemAula>
export const doDiaSemAula = z.object({ id })

export interface DiaSemAula {
  id: number
  semestreId: number
  data: string
  motivo: string
}

// ---------------------------------------------------------------------------
// Herança do semestre anterior (UC02; RF060, RF061)
// ---------------------------------------------------------------------------

/**
 * O que a herança traz do semestre anterior. As salas de referência das turmas
 * do técnico integrado vêm só no 2º semestre do mesmo ano letivo (RN22), para a
 * turma de mesmo nome. As disciplinas fora da sala valem para todos os
 * semestres e não precisam de herança.
 */
export const GRUPOS_DA_HERANCA = ["salas_de_referencia", "usos_fixos", "destinacoes", "vistorias"] as const
export type GrupoDaHeranca = (typeof GRUPOS_DA_HERANCA)[number]

export const ROTULO_DO_GRUPO_DA_HERANCA: Readonly<Record<GrupoDaHeranca, string>> = {
  salas_de_referencia: "Salas de referência do técnico",
  usos_fixos: "Usos fixos não letivos",
  destinacoes: "Destinações de salas",
  vistorias: "Vistorias das salas",
}

/**
 * `origemId`: de onde herdar. Sem ele, o semestre imediatamente anterior. Com dois semestres em
 * preparação, o anterior pode estar vazio; a pessoa escolhe outro anterior (o de trabalho, por exemplo).
 */
export const previaDaHeranca = z.object({ semestreId: id, origemId: id.optional() })

/** Os registros escolhidos na prévia, pela chave que a prévia deu. */
export const herdar = z.object({
  semestreId: id,
  /** O mesmo semestre de origem que a prévia usou. */
  origemId: id.optional(),
  escolhidos: z.array(z.string().min(1)).default([]),
  /**
   * O aviso que a prévia mostrou em cada registro escolhido, pela chave (RN25).
   * Escolher o registro com o aviso à vista é a confirmação: o registro cujo
   * aviso de agora não é o que veio aqui fica de fora, com o aviso novo.
   */
  avisosVistos: z.record(z.string(), z.string()).default({}),
})
export type Herdar = z.input<typeof herdar>

export interface RegistroHerdavel {
  /** Identifica o registro na escolha, como "uso_fixo:12". */
  chave: string
  grupo: GrupoDaHeranca
  /** Como a tela mostra, como "BPRI-1-21 · Manhã · Reunião pedagógica". */
  descricao: string
  /** Por que não pode entrar; `null` quando pode. */
  motivo: string | null
  /**
   * O que pede atenção mas não impede, como a sala de referência acima da
   * capacidade da turma (RN25): escolher o registro com o aviso à vista é a
   * confirmação. `null` sem aviso.
   */
  aviso: string | null
}

export interface PreviaDaHeranca {
  origem: { id: number; codigo: string }
  /** Os semestres anteriores ao destino, do mais recente ao mais antigo: de onde é possível herdar. */
  origens: { id: number; codigo: string }[]
  destino: { id: number; codigo: string }
  registros: RegistroHerdavel[]
}

export interface ResultadoDaHeranca {
  gravados: Record<GrupoDaHeranca, number>
  /** O que ficou de fora, com o motivo, inclusive por choque entre os escolhidos. */
  recusas: { descricao: string; motivo: string }[]
}
