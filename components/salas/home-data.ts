import {
  Armchair,
  LayoutGrid,
  TriangleAlert,
  Users,
  type LucideIcon,
} from "lucide-react"

import {
  explicacaoPendencias,
  pendencias as pendenciasCompletas,
  rotuloDoTipo,
  tipos,
} from "@/components/salas/pendencias/pendencias-data"

/**
 * Conteúdo da tela Início. Hoje é fixture: os números do protótipo (Figma
 * 107:2) moram aqui para que trocar por API real seja mexer só neste arquivo,
 * como já acontece com header-data.ts.
 *
 * O que são pendências não é copiado daqui: a lista completa vive em
 * pendencias/pendencias-data.ts, e os motivos, a lista resumida e o total são
 * derivados de lá. Dois fixtures do mesmo domínio sempre acabam discordando.
 */

/** Tom semântico: define cor de tile, borda e número. */
export type Tom = "erro" | "alerta" | "ok"

export type Kpi = {
  id: string
  valor: number
  /** Complemento miúdo ao lado do número, ex.: "de 21". */
  sufixo?: string
  rotulo: string
  tom: Tom
  icone: LucideIcon
  /** Texto do (i). Nosso texto — o protótipo só desenha o affordance. */
  explicacao: string
}

export type Motivo = { rotulo: string; quantidade: number; tom: Tom }

export type Pendencia = {
  id: string
  /** Ex.: "911C". */
  turma: string
  /** Motivo curto, depois do "·". */
  motivo: string
  detalhe: string
}

export type Etapa = {
  rotulo: string
  /** Linha miúda à direita, ex.: "22 de 25 salas vistoriadas". */
  valor: string
  atual?: number
  total?: number
  /** Etapa sem contagem (importação): barra cheia. */
  concluida?: boolean
}

export type Mudanca = {
  sala: string
  periodo: string
  de: string
  para: string
}

export const kpis: Kpi[] = [
  {
    id: "salas-referencia",
    valor: 18,
    sufixo: "de 21",
    rotulo: "turmas com sala de referência",
    tom: "erro",
    icone: LayoutGrid,
    explicacao:
      "Sala de referência é a sala atribuída à turma para a maior parte das aulas. As turmas que faltam ainda não aparecem no mapa.",
  },
  {
    id: "pendencias",
    valor: 15,
    rotulo: "pendências antes da divulgação",
    tom: "alerta",
    icone: TriangleAlert,
    explicacao: explicacaoPendencias,
  },
  {
    id: "acima-capacidade",
    valor: 1,
    rotulo: "turmas acima da capacidade",
    tom: "erro",
    icone: Users,
    explicacao:
      "Turma com mais alunos do que as cadeiras da sala atribuída.",
  },
  {
    id: "sobra-cadeiras",
    valor: 2,
    rotulo: "turmas com sobra de cadeiras",
    tom: "ok",
    icone: Armchair,
    explicacao:
      "Sala que ficou com cadeiras livres depois de alocadas as turmas — espaço que ainda dá para aproveitar.",
  },
]

/** Uma linha por tipo do protótipo, com a contagem que a lista completa dá. */
export const motivos: Motivo[] = tipos.map((tipo) => ({
  rotulo: tipo.rotulo,
  quantidade: pendenciasCompletas.filter((p) => p.tipo === tipo.id).length,
  tom: tipo.tom,
}))

/** As cinco mais urgentes, na ordem em que a tela de pendências as mostra. */
export const pendencias: Pendencia[] = pendenciasCompletas.slice(0, 5).map((p) => ({
  id: p.id,
  turma: p.turma,
  motivo: rotuloDoTipo(p.tipo).toLowerCase(),
  detalhe: p.detalhe,
}))

/** Total de pendências e quantas ficam fora desta lista resumida. */
export const pendenciasTotal = pendenciasCompletas.length
export const pendenciasOmitidas = pendenciasTotal - pendencias.length

export const etapas: Etapa[] = [
  {
    rotulo: "Horário oficial importado",
    valor: "versão 2 · 03/03/2026",
    concluida: true,
  },
  {
    rotulo: "Vistoria das salas",
    valor: "22 de 25 salas vistoriadas",
    atual: 22,
    total: 25,
  },
  { rotulo: "Turmas com sala de referência", valor: "18 de 21", atual: 18, total: 21 },
  { rotulo: "Aulas de encaixe", valor: "0 de 9 com sala", atual: 0, total: 9 },
]

export const mapa = {
  versao: 3,
  divulgadaEm: "02/03/2026",
  divulgadaPor: "Marina Costa",
  mudancasNaoDivulgadas: 4,
  nota: "Quem recebeu a versão 3 ainda não vê essas mudanças.",
  mudancas: [
    { sala: "BPRI-1-07", periodo: "manhã", de: "411C", para: "sem turma" },
    { sala: "BPRI-2-11", periodo: "manhã", de: "sem turma", para: "411C" },
    { sala: "BINF-1-05", periodo: "tarde", de: "sem turma", para: "922C" },
    {
      sala: "BPRI-2-05",
      periodo: "noite",
      de: "sem turma",
      para: "8º P de Letras",
    },
  ] satisfies Mudanca[],
}

/** Destinos reais. O que não tem rota não vira botão (decisão da tela). */
export const hrefs = {
  verMapa: "/salas/mapa",
  verPendencias: "/alocacao/pendencias",
}
