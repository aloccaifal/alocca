import type { Dia } from "../classes/detail-data"
import type { Turma, Turno } from "../classes/classes-data"

export const motivosEncaixe = [
  "Contraturno",
  "Reoferta",
  "Conflito com a nova versão do horário",
] as const

export type MotivoEncaixe = (typeof motivosEncaixe)[number]

export const rotuloMotivo: Record<MotivoEncaixe, string> = {
  Contraturno: "Contraturno",
  Reoferta: "Reoferta",
  "Conflito com a nova versão do horário": "Conflito com o horário",
}

export type AulaSemSalaBase = {

  id: string

  turma: string | null

  nome: string | null
  disciplina: string
  turno: Turno
  dia: Dia

  faixas: number[]
  motivo: MotivoEncaixe

  alunos: number | null
}

export type AulaEncaixe = AulaSemSalaBase & {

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

export const avisoConflito =
  "A aula mudou de dia ou de faixa de horário, e a sala de referência já tem uso na nova faixa."

export function turmaDaAula(aula: AulaSemSalaBase, turmas: Turma[]): Turma | undefined {
  if (!aula.turma) return undefined
  return turmas.find((t) => t.codigo === aula.turma)
}
