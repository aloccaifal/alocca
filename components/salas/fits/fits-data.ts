/**
 * Dados da tela de Encaixes.
 *
 * Uma aula chega aqui quando ela existe no horário mas não tem onde acontecer:
 * é de contraturno, é reoferta, ou a sala de referência já está tomada naquela
 * faixa. O protótipo (`aulasSemSala`) desenha nove; estas seis são as que o
 * fixture deste sistema já anuncia em Pendências — os mesmos `id`, para que as
 * duas telas falem da mesma aula. O que a pessoa dá de sala a uma delas não
 * vive aqui: vive na loja da sessão (`fits-store`).
 */

import type { Dia } from "../classes/detail-data"
import type { Turma, Turno } from "../classes/classes-data"

export const motivosEncaixe = [
  "Contraturno",
  "Reoferta",
  "Conflito com a nova versão do horário",
] as const

export type MotivoEncaixe = (typeof motivosEncaixe)[number]

/** No chip o motivo comprido não cabe; na descrição do card ele aparece por extenso. */
export const rotuloMotivo: Record<MotivoEncaixe, string> = {
  Contraturno: "Contraturno",
  Reoferta: "Reoferta",
  "Conflito com a nova versão do horário": "Conflito com o horário",
}

/** A aula como o horário a conhece, antes de qualquer sala. */
export type AulaSemSalaBase = {
  /** Mesmo id da pendência que anuncia a aula — é assim que as duas telas batem. */
  id: string
  /** Código da turma; null quando a aula não pertence a nenhuma turma do horário. */
  turma: string | null
  /** Nome da aula quando não há turma ("Reoferta de Biologia"). */
  nome: string | null
  disciplina: string
  turno: Turno
  dia: Dia
  /** Faixas do turno, 1-based, como a grade numera. */
  faixas: number[]
  motivo: MotivoEncaixe
  /** Alunos considerados; null = vale a quantidade da turma. */
  alunos: number | null
}

/** A aula com o que a sessão já decidiu sobre ela. */
export type AulaEncaixe = AulaSemSalaBase & {
  /** Sala dada em Encaixes. null = ainda espera. */
  sala: string | null
}

export const aulasSemSala: AulaSemSalaBase[] = [
  {
    id: "aula-911c-projeto",
    turma: "911C",
    nome: null,
    disciplina: "Projeto Integrador",
    turno: "Tarde",
    dia: "Quinta",
    faixas: [1, 2],
    motivo: "Contraturno",
    alunos: null,
  },
  {
    id: "aula-211c-desenho",
    turma: "211C",
    nome: null,
    disciplina: "Desenho Técnico",
    turno: "Tarde",
    dia: "Segunda",
    faixas: [1, 2],
    motivo: "Contraturno",
    alunos: null,
  },
  {
    id: "aula-reoferta-biologia",
    turma: null,
    nome: "Reoferta de Biologia",
    disciplina: "Biologia",
    turno: "Tarde",
    dia: "Quarta",
    faixas: [3],
    motivo: "Reoferta",
    alunos: 18,
  },
  {
    id: "aula-912c-fisica",
    turma: "912C",
    nome: null,
    disciplina: "Física",
    turno: "Manhã",
    dia: "Quarta",
    faixas: [2],
    motivo: "Conflito com a nova versão do horário",
    alunos: null,
  },
  {
    id: "aula-922c-projeto",
    turma: "922C",
    nome: null,
    disciplina: "Projeto Integrador",
    turno: "Tarde",
    dia: "Sexta",
    faixas: [1, 2],
    motivo: "Contraturno",
    alunos: null,
  },
  {
    id: "aula-311c-calculo",
    turma: "311C",
    nome: null,
    disciplina: "Cálculo",
    turno: "Manhã",
    dia: "Terça",
    faixas: [3],
    motivo: "Conflito com a nova versão do horário",
    alunos: null,
  },
]

export const explicacaoEncaixe =
  "Alocação de uma aula numa faixa livre de outra sala, como no contraturno e na reoferta. Só aquelas aulas recebem a sala — o resto da grade da turma não muda."

export const descricaoEncaixes =
  "Aulas de contraturno, reoferta ou em conflito com a nova versão do horário. Cada uma recebe a sala só naquelas faixas."

/** O que a tela avisa sobre uma aula em conflito com o horário novo. */
export const avisoConflito =
  "A aula mudou de dia ou de faixa de horário, e a sala de referência já tem uso na nova faixa."

/** Turma da aula, quando ela pertence a uma — o resto a tela lê do fixture. */
export function turmaDaAula(aula: AulaSemSalaBase, turmas: Turma[]): Turma | undefined {
  if (!aula.turma) return undefined
  return turmas.find((t) => t.codigo === aula.turma)
}
