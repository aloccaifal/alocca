import {
  Armchair,
  LayoutGrid,
  TriangleAlert,
  Users,
  type LucideIcon,
} from "lucide-react"

/**
 * Conteúdo da tela Início. Hoje é fixture: os números do protótipo (Figma
 * 107:2) moram aqui para que trocar por API real seja mexer só neste arquivo,
 * como já acontece com header-data.ts.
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
    explicacao:
      "Pendência é o que impede divulgar o mapa: turma ou aula sem sala, capacidade estourada, conflito com o horário. Todas precisam ser resolvidas antes da divulgação.",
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

export const motivos: Motivo[] = [
  { rotulo: "Turma sem sala", quantidade: 3, tom: "erro" },
  { rotulo: "Acima da capacidade", quantidade: 1, tom: "erro" },
  { rotulo: "Aula sem sala", quantidade: 7, tom: "alerta" },
  {
    rotulo: "Conflito com a nova versão do horário",
    quantidade: 2,
    tom: "alerta",
  },
  { rotulo: "Eventualidade sem ocorrência", quantidade: 1, tom: "alerta" },
  { rotulo: "Sem estimativa de alunos", quantidade: 1, tom: "alerta" },
]

export const pendencias: Pendencia[] = [
  {
    id: "911c",
    turma: "911C",
    motivo: "turma sem sala",
    detalhe: "Nenhuma sala de referência na manhã",
  },
  {
    id: "913c",
    turma: "913C",
    motivo: "turma sem sala",
    detalhe: "Nenhuma sala de referência na manhã",
  },
  {
    id: "eng-civ-3p",
    turma: "3º P de Engenharia Civil",
    motivo: "acima da capacidade",
    detalhe: "Cálculo com 45 alunos na BPRI-2-17 (40 cadeiras)",
  },
  {
    id: "tur-1p-noite",
    turma: "1º P de Gestão de Turismo",
    motivo: "turma sem sala",
    detalhe: "Nenhuma sala de referência na noite",
  },
  {
    id: "tur-1p-estimativa",
    turma: "1º P de Gestão de Turismo",
    motivo: "sem estimativa de alunos",
    detalhe: "Quantidade de alunos desconhecida até as chamadas do SISU",
  },
]

/** Total de pendências e quantas ficam fora desta lista resumida. */
export const pendenciasTotal = motivos.reduce((s, m) => s + m.quantidade, 0)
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
