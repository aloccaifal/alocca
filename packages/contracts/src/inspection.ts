/**
 * Contratos da Vistoria (UC23 a UC25, UC27): catálogo de itens, andamento e
 * vistoria da sala no semestre.
 *
 * A vistoria pode ser salva como rascunho. Só a concluída muda a capacidade e
 * os defeitos da sala (RN09, RN13), e ela só se conclui com as cadeiras
 * contadas e nenhuma unidade sem verificar (RN50).
 */
import { z } from "zod"

import { busca, data, id, paginacao } from "./common"

// ---------------------------------------------------------------------------
// Catálogo (UC23)
// ---------------------------------------------------------------------------

const nomeDoItem = z.string().trim().min(1, "Diga o nome do item.")

export const incluirItem = z.object({ nome: nomeDoItem })
export const renomearItem = z.object({ id, nome: nomeDoItem })
export const doItem = z.object({ id })

export interface ItemDoCatalogo {
  id: number
  nome: string
  /** Sai do formulário sem apagar o que as vistorias anteriores contaram. */
  noFormulario: boolean
  ordem: number
}

// ---------------------------------------------------------------------------
// Andamento (UC25)
// ---------------------------------------------------------------------------

/** Os grupos do protótipo. */
export const GRUPOS = ["rascunho", "pendente", "defeito", "sem_capacidade"] as const
export type Grupo = (typeof GRUPOS)[number]

export const ROTULO_DO_GRUPO: Readonly<Record<Grupo, string>> = {
  rascunho: "Em andamento",
  pendente: "Pendentes",
  defeito: "Com defeito",
  sem_capacidade: "Sem cadeiras informadas",
}

export const andamento = z.object({
  semestreId: id,
  blocoId: id.optional(),
  grupo: z.enum(GRUPOS).optional(),
  busca,
})
export type FiltrosDoAndamento = z.input<typeof andamento>

export interface SalaNoAndamento {
  salaId: number
  codigo: string
  bloco: string
  /** A vistoria da sala neste semestre. */
  situacao: "concluida" | "rascunho" | "pendente"
  capacidade: number | null
  defeitos: number
}

export interface Andamento {
  /** Salas ativas e vistorias concluídas no semestre, por bloco. */
  porBloco: { sigla: string; ativas: number; feitas: number }[]
  /** Quantas salas ativas há em cada grupo, sem os filtros. */
  grupos: Record<Grupo, number> & { todas: number }
  /** As salas ativas, com os filtros. */
  salas: SalaNoAndamento[]
}

// ---------------------------------------------------------------------------
// Vistoria da sala (UC24, UC27)
// ---------------------------------------------------------------------------

const quantidade = z.number().int().min(0, "Não pode ser negativa.")

export const itemContado = z
  .object({
    itemVistoriaId: id,
    totalPresente: quantidade,
    comProblema: quantidade.default(0),
    naoVerificados: quantidade.default(0),
    problema: z
      .string()
      .trim()
      .nullish()
      .transform((valor) => valor || null),
  })
  .refine((i) => i.comProblema + i.naoVerificados <= i.totalPresente, {
    message: "Soma maior que o total.",
    path: ["comProblema"],
  })

const contagem = z.object({
  salaId: id,
  semestreId: id,
  /** Dia da vistoria; sem ele, hoje. */
  data: data.optional(),
  cadeirasPresentes: quantidade.nullish().transform((valor) => valor ?? null),
  cadeirasComProblema: quantidade.default(0),
  cadeirasNaoVerificadas: quantidade.default(0),
  observacoes: z
    .string()
    .trim()
    .nullish()
    .transform((valor) => valor || null),
  itens: z.array(itemContado).default([]),
})

function conferirCadeiras(v: z.output<typeof contagem>, ctx: z.RefinementCtx) {
  if (v.cadeirasPresentes != null && v.cadeirasComProblema + v.cadeirasNaoVerificadas > v.cadeirasPresentes) {
    ctx.addIssue({
      code: "custom",
      message: "Há mais cadeiras com problema do que cadeiras presentes.",
      path: ["cadeirasComProblema"],
    })
  }
  const repetidos = v.itens.filter((item, i) => v.itens.findIndex((outro) => outro.itemVistoriaId === item.itemVistoriaId) !== i)
  if (repetidos.length) ctx.addIssue({ code: "custom", message: "Um item aparece duas vezes.", path: ["itens"] })
}

export const salvarRascunho = contagem.superRefine(conferirCadeiras)
export type SalvarRascunho = z.input<typeof salvarRascunho>

/** A conclusão pede as cadeiras contadas e nenhuma unidade sem verificar (RN50). */
export const concluirVistoria = contagem.superRefine((v, ctx) => {
  conferirCadeiras(v, ctx)
  if (v.cadeirasPresentes == null) {
    ctx.addIssue({ code: "custom", message: "Informe o total de cadeiras.", path: ["cadeirasPresentes"] })
  }
  if (v.cadeirasNaoVerificadas > 0 || v.itens.some((i) => i.naoVerificados > 0)) {
    ctx.addIssue({
      code: "custom",
      message: "Há unidades não verificadas. Confira ou salve como rascunho.",
      path: v.cadeirasNaoVerificadas > 0 ? ["cadeirasNaoVerificadas"] : ["itens"],
    })
  }
})
export type ConcluirVistoria = z.input<typeof concluirVistoria>

export const daSalaNoSemestre = z.object({ salaId: id, semestreId: id })
export const vistoriasDaSala = paginacao.extend({ salaId: id })
export const daVistoria = z.object({ id })

export interface ItemVistoriado {
  itemVistoriaId: number
  item: string
  totalPresente: number
  comProblema: number
  naoVerificados: number
  emCondicoes: number
  problema: string | null
}

export interface Vistoria {
  id: number
  salaId: number
  codigoDaSala: string
  semestre: { id: number; codigo: string }
  situacao: "rascunho" | "concluida"
  data: string | null
  cadeirasPresentes: number | null
  cadeirasComProblema: number
  cadeirasNaoVerificadas: number
  /** Presentes menos com problema menos não verificadas. */
  cadeirasEmCondicoes: number | null
  observacoes: string | null
  concluidaEm: string | null
  itens: ItemVistoriado[]
}

/** O que o formulário da vistoria precisa para abrir. */
export interface FormularioDaVistoria {
  /** A vistoria da sala neste semestre, rascunho ou concluída, se houver. */
  vistoria: Vistoria | null
  /** A capacidade de hoje, da última vistoria concluída (RN09). */
  capacidadeAtual: number | null
  /** Os itens do catálogo que estão no formulário, em ordem. */
  itens: ItemDoCatalogo[]
}

/** Resumo de uma vistoria concluída, para a lista das anteriores. */
export interface VistoriaAnterior {
  id: number
  semestre: string
  data: string | null
  cadeirasEmCondicoes: number | null
  itensComProblema: number
}

/** Vistoria concluída, com a capacidade da sala antes e depois. */
export interface VistoriaConcluida {
  vistoria: Vistoria
  capacidadeAntes: number | null
  capacidadeDepois: number | null
}
