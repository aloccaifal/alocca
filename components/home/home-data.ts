import {
  Armchair,
  LayoutGrid,
  TriangleAlert,
  Users,
  type LucideIcon,
} from "lucide-react"

import { explicacaoPendencias } from "@/components/backlog/backlog-data"
import { COM_SALA, hrefDasTurmasNaSituacao } from "@/components/classes/logic"

export type Tom = "erro" | "alerta" | "ok"

/** O que cada indicador da Início é. O número vem do banco (`PainelDaInicio`). */
export type Kpi = {
  id: "salas-referencia" | "pendencias" | "acima-capacidade" | "sobra-cadeiras"
  rotulo: string
  /** O tom quando há o que resolver; sem nada a resolver, o indicador fica `ok`. */
  tom: Tom
  icone: LucideIcon

  explicacao: string
  /** A lista que o número conta, já filtrada (RF059). */
  href: string
}

/** O indicador com o número do banco; `valor` nulo é o que não deu para ler (sem permissão, banco fora). */
export type KpiComValor = Kpi & { valor: number | null; sufixo?: string }

export type Etapa = {
  rotulo: string

  valor: string
  atual?: number
  total?: number

  concluida?: boolean
}

/**
 * A Início lida do banco, no semestre da tela. Cada parte é lida por conta própria: `null` é a parte que
 * não deu para ler (quem não consulta a vistoria, por exemplo), e o resto da tela abre do mesmo jeito.
 */
export type PainelDaInicio = {
  /** O motivo de não haver o que mostrar, como o banco sem semestre de trabalho; a tela o mostra no topo. */
  aviso: string | null
  turmas: { total: number; comSala: number; acimaDaCapacidade: number; sobraDeCadeiras: number } | null
  /** A última versão do horário importada; `ultima` nula é o semestre ainda sem horário. */
  horario: { ultima: { numero: number; em: string } | null } | null
  vistoria: { feitas: number; total: number } | null
  /** As aulas que vão para os encaixes (contraturno, sala ocupada) e quantas já têm sala. */
  encaixes: { comSala: number; total: number } | null
  mapa: {
    ultimaVersao: { numero: number; divulgadaEm: string; divulgadaPor: string } | null
    /** O que mudou desde a última versão divulgada; `null` sem versão, ou sem a cópia do mapa nela. */
    mudancas: { sala: string; turno: string; antes: string | null; depois: string | null }[] | null
  } | null
}

export const kpis: Kpi[] = [
  {
    id: "salas-referencia",
    rotulo: "turmas com sala de referência",
    tom: "erro",
    icone: LayoutGrid,
    explicacao:
      "Sala de referência é a sala atribuída à turma para a maior parte das aulas. As turmas que faltam ainda não aparecem no mapa.",
    href: hrefDasTurmasNaSituacao(COM_SALA),
  },
  {
    id: "pendencias",
    rotulo: "pendências antes da divulgação",
    tom: "alerta",
    icone: TriangleAlert,
    explicacao: explicacaoPendencias,
    href: "/alocacao/pendencias",
  },
  {
    id: "acima-capacidade",
    rotulo: "turmas acima da capacidade",
    tom: "erro",
    icone: Users,
    explicacao:
      "Turma com mais alunos do que as cadeiras da sala atribuída.",
    href: hrefDasTurmasNaSituacao("acima_da_capacidade"),
  },
  {
    id: "sobra-cadeiras",
    rotulo: "turmas com sobra de cadeiras",
    tom: "ok",
    icone: Armchair,
    explicacao:
      "Sala que ficou com cadeiras livres depois de alocadas as turmas — espaço que ainda dá para aproveitar.",
    href: hrefDasTurmasNaSituacao("sobra_de_cadeiras"),
  },
]

/** Quantas mudanças ainda não divulgadas o card do mapa lista; o resto fica no Mapa de salas. */
export const MUDANCAS_NO_CARD = 5

export const hrefs = {
  verMapa: "/salas/mapa",
  verPendencias: "/alocacao/pendencias",
}
