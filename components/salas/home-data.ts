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
} from "@/components/salas/backlog/backlog-data"

export type Tom = "erro" | "alerta" | "ok"

export type Kpi = {
  id: string
  valor: number

  sufixo?: string
  rotulo: string
  tom: Tom
  icone: LucideIcon

  explicacao: string
}

export type Motivo = { rotulo: string; quantidade: number; tom: Tom }

export type Pendencia = {
  id: string

  turma: string

  motivo: string
  detalhe: string
}

export type Etapa = {
  rotulo: string

  valor: string
  atual?: number
  total?: number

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

export const motivos: Motivo[] = tipos.map((tipo) => ({
  rotulo: tipo.rotulo,
  quantidade: pendenciasCompletas.filter((p) => p.tipo === tipo.id).length,
  tom: tipo.tom,
}))

export const pendencias: Pendencia[] = pendenciasCompletas.slice(0, 5).map((p) => ({
  id: p.id,
  turma: p.turma,
  motivo: rotuloDoTipo(p.tipo).toLowerCase(),
  detalhe: p.detalhe,
}))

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

export const hrefs = {
  verMapa: "/salas/mapa",
  verPendencias: "/alocacao/pendencias",
}
