import { salaAtual } from "../registry/registry-store"
import type { Dia } from "./detail-data"

export type Turno = "Manhã" | "Tarde" | "Noite"

export type AulaManual = {
  disciplina: string
  docente: string

  alunos: number | null

  local: string
}

export type AulaSemSalaEscrita = {
  id: string
  disciplina: string

  quando: string
  motivo: string
  turno: Turno
  dia: Dia

  faixas: number[]

  alunos: number | null
}

export const ordemTurno: Turno[] = ["Manhã", "Tarde", "Noite"]

export type Situacao =
  | "sem-sala"
  | "sem-estimativa"
  | "acima-capacidade"
  | "sobra-cadeiras"
  | "alocada"

export type Turma = {
  id: string

  codigo: string

  ingresso: boolean
  curso: string

  nivel?: string
  turno: Turno

  alunos?: number

  sala?: string

  salaAnterior?: string

  variacao?: number

  gradeEditada?: Record<string, AulaManual | null>

  aulasSemSala?: AulaSemSalaEscrita[]

  ajustes?: Record<string, string>

  qtdDisciplina?: Record<string, number>

  docentes?: Record<string, string>

  manual?: boolean

  /** Veio do horário gravado no banco: a grade é a do banco, sem o modelo do protótipo. */
  doBanco?: boolean

  vagas?: number
}

export const turmas: Turma[] = [

  {
    id: "911c-manha",
    codigo: "911C",
    ingresso: true,
    curso: "Desenvolvimento de Sistemas",
    nivel: "Técnico",
    turno: "Manhã",
    alunos: 40,
    variacao: 1,
  },
  {
    id: "912c-manha",
    codigo: "912C",
    ingresso: false,
    curso: "Desenvolvimento de Sistemas",
    nivel: "Técnico",
    turno: "Manhã",
    alunos: 35,
    sala: "BPRI-1-24",
    variacao: 0,
  },
  {
    id: "211c-manha",
    codigo: "211C",
    ingresso: true,
    curso: "Edificações",
    nivel: "Técnico",
    turno: "Manhã",
    alunos: 40,
    sala: "BPRI-1-04",
    variacao: 2,
  },
  {
    id: "411c-manha",
    codigo: "411C",
    ingresso: true,
    curso: "Eletrotécnica",
    nivel: "Técnico",
    turno: "Manhã",
    alunos: 38,
    sala: "BPRI-2-11",
    variacao: 3,
  },
  {
    id: "711c-manha",
    codigo: "711C",
    ingresso: true,
    curso: "Química",
    nivel: "Técnico",
    turno: "Manhã",
    alunos: 36,
    sala: "BQUI-2-04",
    variacao: 4,
  },
  {
    id: "913c-manha",
    codigo: "913C",
    ingresso: false,
    curso: "Desenvolvimento de Sistemas",
    nivel: "Técnico",
    turno: "Manhã",
    alunos: 33,
    variacao: 1,
  },
  {
    id: "921c-tarde",
    codigo: "921C",
    ingresso: true,
    curso: "Desenvolvimento de Sistemas",
    nivel: "Técnico",
    turno: "Tarde",
    alunos: 38,
    sala: "BPRI-1-03",
    variacao: 1,
  },
  {
    id: "221c-tarde",
    codigo: "221C",
    ingresso: true,
    curso: "Edificações",
    nivel: "Técnico",
    turno: "Tarde",
    alunos: 40,
    sala: "BPRI-1-04",
    variacao: 2,
  },
  {
    id: "421c-tarde",
    codigo: "421C",
    ingresso: true,
    curso: "Eletrotécnica",
    nivel: "Técnico",
    turno: "Tarde",
    alunos: 30,
    sala: "BPRI-1-07",
    variacao: 3,
  },
  {
    id: "721c-tarde",
    codigo: "721C",
    ingresso: true,
    curso: "Química",
    nivel: "Técnico",
    turno: "Tarde",
    alunos: 34,
    sala: "BQUI-1-13",
    variacao: 4,
  },

  {

    id: "311c-manha",
    codigo: "311C",
    ingresso: false,
    curso: "Edificações",
    nivel: "Técnico",
    turno: "Manhã",
    alunos: 28,
    sala: "BPRI-1-07",
    variacao: 2,
  },
  {
    id: "922c-tarde",
    codigo: "922C",
    ingresso: true,
    curso: "Desenvolvimento de Sistemas",
    nivel: "Técnico",
    turno: "Tarde",
    alunos: 36,
    sala: "BINF-T-02",
    variacao: 1,
  },
  {

    id: "3p-eng-civil-noite",
    codigo: "3º P de Engenharia Civil",
    ingresso: false,
    curso: "Engenharia Civil",
    turno: "Noite",
    alunos: 45,
    sala: "BPRI-2-17",
    variacao: 1,
  },
  {

    id: "1p-gestao-turismo-noite",
    codigo: "1º P de Gestão de Turismo",
    ingresso: true,
    curso: "Gestão de Turismo",
    turno: "Noite",
    variacao: 2,
  },
  {

    id: "8p-letras-noite",
    codigo: "8º P de Letras",
    ingresso: false,
    curso: "Letras",
    turno: "Noite",
    alunos: 22,
    sala: "BPRI-2-05",
    variacao: 3,
  },
  {
    id: "412c-manha",
    codigo: "412C",
    ingresso: true,
    curso: "Eletrotécnica",
    nivel: "Técnico",
    turno: "Manhã",
    alunos: 34,
    sala: "BPRI-1-17",
    variacao: 3,
  },
  {
    id: "712c-manha",
    codigo: "712C",
    ingresso: true,
    curso: "Química",
    nivel: "Técnico",
    turno: "Manhã",
    alunos: 30,
    sala: "BQUI-1-13",
    variacao: 4,
  },
  {
    id: "923c-tarde",
    codigo: "923C",
    ingresso: false,
    curso: "Desenvolvimento de Sistemas",
    nivel: "Técnico",
    turno: "Tarde",
    alunos: 31,
    sala: "BPRI-1-05",
    variacao: 2,
  },
  {
    id: "222c-tarde",
    codigo: "222C",
    ingresso: true,
    curso: "Edificações",
    nivel: "Técnico",
    turno: "Tarde",
    alunos: 36,
    sala: "BEDI-1-02",
    variacao: 3,
  },
  {
    id: "722c-tarde",
    codigo: "722C",
    ingresso: true,
    curso: "Química",
    nivel: "Técnico",
    turno: "Tarde",
    alunos: 32,
    sala: "BQUI-2-04",
    variacao: 4,
  },
  {
    id: "422c-tarde",
    codigo: "422C",
    ingresso: true,
    curso: "Eletrotécnica",
    nivel: "Técnico",
    turno: "Tarde",
    alunos: 28,
    sala: "BELE-T-04",
    variacao: 1,
  },
]

export const turmasTotal = turmas.length

export function codigoDaTurma(id: string, lista: Turma[] = turmas): string | undefined {
  return lista.find((t) => t.id === id)?.codigo
}

const colador = new Intl.Collator("pt-BR")

export const cursos = [...new Set(turmas.map((t) => t.curso))].sort((a, b) =>
  colador.compare(a, b),
)

export const turnos = ordemTurno.filter((t) => turmas.some((x) => x.turno === t))

export function cadeirasDaTurma(turma: Turma): number | null {
  if (!turma.sala) return null
  return salaAtual(turma.sala)?.cadeiras ?? null
}

/** `limiteSobra` é a fração da capacidade abaixo da qual sobram cadeiras: a da configuração (RF052). */
export function situacaoDaTurma(turma: Turma, limiteSobra: number): Situacao {
  if (!turma.sala) return "sem-sala"
  if (turma.alunos == null) return "sem-estimativa"
  const cadeiras = cadeirasDaTurma(turma)
  if (cadeiras !== null && turma.alunos > cadeiras) return "acima-capacidade"
  if (cadeiras && turma.alunos < limiteSobra * cadeiras) return "sobra-cadeiras"
  return "alocada"
}

export const rotuloSituacao: Record<Situacao, string> = {
  "sem-sala": "Sem sala",
  "sem-estimativa": "Sem estimativa de alunos",
  "acima-capacidade": "Acima da capacidade",
  "sobra-cadeiras": "Sobra de cadeiras",
  alocada: "Alocada",
}

export const tomSituacao: Record<Situacao, "critico" | "atencao" | "info" | "ok"> = {
  "sem-sala": "critico",
  "acima-capacidade": "critico",
  "sem-estimativa": "atencao",
  "sobra-cadeiras": "info",
  alocada: "ok",
}

export const explicacaoTurmas =
  "Turma é o grupo que recebe uma sala de referência no turno. As aulas herdam essa sala; laboratório e disciplina fora da sala têm sala própria."

export const explicacaoQuantidade =
  "Quantos alunos a sala precisa comportar. Antes da matrícula contada, é a estimativa da turma; sem estimativa, a célula fica vazia em vez de um zero."
