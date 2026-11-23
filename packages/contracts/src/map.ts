/**
 * Contratos do Mapa de salas (UC40 a UC42; RF006, RF062 a RF065; RN10, RN28, RN42).
 *
 * O mapa é calculado a cada leitura: uma linha por sala, agrupada por bloco e
 * andar, e uma célula por turno com a turma de referência, o uso fixo ou o
 * curso a que a sala está destinada. Divulgar grava a versão com a cópia do
 * mapa daquele momento; as mudanças de uma versão são a diferença para a cópia
 * da anterior, e não são digitadas (RN42).
 */
import { z } from "zod"

import { id } from "./common"
import type { TipoDeSala } from "./registry"
import type { Situacao } from "./semesters"

// ---------------------------------------------------------------------------
// Mapa do semestre (UC40)
// ---------------------------------------------------------------------------

/** O mapa inteiro, ou filtrado por bloco, curso ou turno, como na exportação (RF064). */
export const mapaDoSemestre = z.object({
  semestreId: id,
  blocoId: id.optional(),
  cursoId: id.optional(),
  turnoId: z.number().int().min(1).optional(),
})
export type FiltrosDoMapa = z.input<typeof mapaDoSemestre>

/** O que ocupa a sala no turno, na ordem em que um tira o outro da célula. */
export const TIPOS_DE_CELULA = ["turma", "uso_fixo", "destinacao", "laboratorio", "livre"] as const
export type TipoDeCelula = (typeof TIPOS_DE_CELULA)[number]

export const ROTULO_DO_TIPO_DE_CELULA: Readonly<Record<TipoDeCelula, string>> = {
  turma: "Turma",
  uso_fixo: "Uso fixo",
  destinacao: "Destinada ao curso",
  laboratorio: "Laboratório (horário oficial)",
  livre: "Livre",
}

export interface CursoNoMapa {
  id: number
  sigla: string
  nome: string
}

export interface TurmaNoMapa {
  id: number
  nome: string
  curso: CursoNoMapa
  /** A maior entre a estimativa e as quantidades das disciplinas (RN16); `null` é desconhecida (RN17). */
  quantidadeConsiderada: number | null
  /** A quantidade de alunos passa das cadeiras da sala. Com a capacidade desconhecida, não se sabe (RN10). */
  acimaDaCapacidade: boolean
}

export interface CelulaDoMapa {
  turno: { id: number; nome: string }
  tipo: TipoDeCelula
  /**
   * O texto da célula, como no documento e na cópia da versão: os nomes das
   * turmas, a atividade do uso fixo, o nome do curso destinado em maiúsculas,
   * "laboratório" ou "livre" (RF063).
   */
  conteudo: string
  /** As turmas que têm a sala como sala de referência no turno, em ordem de nome. */
  turmas: TurmaNoMapa[]
  usoFixo: { id: number; atividade: string } | null
  destinacao: { id: number; curso: CursoNoMapa } | null
  /** A célula está diferente na última versão divulgada (RN42). */
  mudou: boolean
}

export interface LinhaDoMapa {
  sala: {
    id: number
    codigo: string
    tipo: TipoDeSala
    /** Cadeiras em condições de uso; `null` é sem capacidade informada (RF006, RN10). */
    capacidade: number | null
  }
  /** Uma por turno, na ordem dos turnos (ou só a do turno filtrado). */
  celulas: CelulaDoMapa[]
}

/** As salas de um bloco, por andar (RF062). 0 é o térreo. */
export interface BlocoDoMapa {
  bloco: { id: number; sigla: string; nome: string }
  andares: { andar: number; linhas: LinhaDoMapa[] }[]
}

/** Uma célula que mudou entre duas cópias do mapa (RN42). */
export interface MudancaDoMapa {
  sala: { id: number; codigo: string }
  turno: { id: number; nome: string }
  /** O conteúdo antes; `null` quando a sala não estava no mapa (sala nova ou reativada). */
  antes: string | null
  /** O conteúdo depois; `null` quando a sala saiu do mapa (sala desativada). */
  depois: string | null
}

/** Situação do mapa em relação à última versão divulgada (03-estados/06-mapa-de-salas). */
export const SITUACOES_DO_MAPA = ["sem_versao", "igual_a_ultima", "com_mudancas", "versao_sem_copia"] as const
export type SituacaoDoMapa = (typeof SITUACOES_DO_MAPA)[number]

export const ROTULO_DA_SITUACAO_DO_MAPA: Readonly<Record<SituacaoDoMapa, string>> = {
  sem_versao: "Sem versão divulgada",
  igual_a_ultima: "Igual à última versão",
  com_mudancas: "Com mudanças não divulgadas",
  versao_sem_copia: "Última versão sem a cópia do mapa",
}

export interface VersaoResumida {
  id: number
  numero: number
  /** Momento da divulgação, em ISO 8601. */
  divulgadaEm: string
  divulgadaPor: { id: number; nome: string }
  observacao: string | null
}

export interface MapaDoSemestre {
  semestre: { id: number; codigo: string; situacao: Situacao }
  /** "SALAS - TURMAS - 2026.1/2026.2": o ano letivo do técnico, ou só o semestre (RF062). */
  titulo: string
  /**
   * O dia do mapa: hoje, dentro do semestre. Antes do início, o primeiro dia;
   * depois do fim, o último. A turma está na sala de referência que vale nesse
   * dia: a troca a partir de uma data entra no mapa nessa data (RN23).
   */
  data: string
  /** Os turnos das colunas, na ordem do dia. */
  turnos: { id: number; nome: string }[]
  blocos: BlocoDoMapa[]
  /** Turmas sem sala de referência no dia (RF063). As de reoferta ficam de fora: vão para os encaixes. */
  turmasSemSala: { id: number; nome: string; curso: CursoNoMapa; turno: { id: number; nome: string } }[]
  situacao: SituacaoDoMapa
  ultimaVersao: VersaoResumida | null
  /**
   * O que mudou desde a última versão divulgada, no mapa inteiro, mesmo com
   * filtros (RN42). `null` sem versão divulgada, ou quando a última versão não
   * tem a cópia do mapa.
   */
  mudancasDesdeADivulgacao: MudancaDoMapa[] | null
}

// ---------------------------------------------------------------------------
// Versões e divulgação (UC41, UC42)
// ---------------------------------------------------------------------------

export const versoesDoMapa = z.object({ semestreId: id })

export const divulgarMapa = z.object({
  semestreId: id,
  /** Para quem foi enviado, por exemplo. */
  observacao: z
    .string()
    .trim()
    .max(500, "A observação tem no máximo 500 caracteres.")
    .nullish()
    .transform((valor) => valor || null),
})
export type DivulgarMapa = z.input<typeof divulgarMapa>

export interface VersaoDoMapa extends VersaoResumida {
  /** A mais recente: é a que a D.E e as coordenações receberam por último. */
  vigente: boolean
  /**
   * As mudanças em relação à versão anterior (RN42). Vazia na versão 1 com
   * cópia, que é o ponto de partida; `null` quando esta versão ou a anterior não
   * tem a cópia do mapa, inclusive na versão 1.
   */
  mudancas: MudancaDoMapa[] | null
}
