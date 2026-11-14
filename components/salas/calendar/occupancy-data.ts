/**
 * O que o calendário tem além do horário: reservas de sala e exceções de turma.
 *
 * Os dois mexem na agenda de uma sala sem mexer na alocação do semestre. A
 * reserva toma faixas de um dia; a exceção diz que, naquele dia, a aula não
 * ocorre ou a turma estará fora — e a sala fica disponível para quem precisar.
 */

import type { Turno } from "../classes/classes-data"

/** As finalidades do glossário, na ordem dele: aula extra, reposição, evento ou outra. */
export const finalidadesReserva = ["Aula extra", "Reposição", "Evento", "Outra"] as const
export type FinalidadeReserva = (typeof finalidadesReserva)[number]

export const situacoesReserva = ["Ativa", "Cancelada"] as const
export type SituacaoReserva = (typeof situacoesReserva)[number]

export type Reserva = {
  id: string
  /** ISO `aaaa-mm-dd` — a reserva é sempre de um dia. */
  data: string
  sala: string
  turno: Turno
  /** Faixas do turno, 1-based, como a grade numera. */
  faixas: number[]
  responsavel: string
  finalidade: FinalidadeReserva
  participantes: number
  situacao: SituacaoReserva
  /** Por que foi cancelada; só existe em reserva cancelada. */
  motivo?: string
  /** Como a série foi pedida, quando a reserva não é avulsa. */
  serie?: string
}

/**
 * Reservas do semestre. São o que a tela de Reservas lista no começo da sessão;
 * o que a pessoa registrar aqui entra na mesma lista pela loja da sessão.
 */
export const reservas: Reserva[] = [
  {
    id: "r1",
    data: "2026-03-25",
    sala: "BINF-T-02",
    turno: "Manhã",
    faixas: [1, 2],
    responsavel: "Coordenação de Informática",
    finalidade: "Evento",
    participantes: 40,
    situacao: "Ativa",
  },
  {
    id: "r2",
    data: "2026-04-15",
    sala: "BPRI-1-07",
    turno: "Manhã",
    faixas: [1, 2],
    responsavel: "Coordenação de Hotelaria",
    finalidade: "Evento",
    participantes: 40,
    situacao: "Ativa",
  },
  {
    id: "r3",
    data: "2026-04-22",
    sala: "BPRI-2-17",
    turno: "Tarde",
    faixas: [3, 4],
    responsavel: "Ana Ribeiro, docente",
    finalidade: "Reposição",
    participantes: 30,
    situacao: "Ativa",
    serie: "Toda quarta até 13/05",
  },
  {
    id: "r4",
    data: "2026-05-20",
    sala: "BPRI-1-03",
    turno: "Manhã",
    faixas: [3, 4],
    responsavel: "Coordenação de Turismo",
    finalidade: "Evento",
    participantes: 35,
    situacao: "Ativa",
  },
  {
    id: "r5",
    data: "2026-03-10",
    sala: "BPRI-2-11",
    turno: "Noite",
    faixas: [1, 2, 3, 4],
    responsavel: "Grêmio estudantil",
    finalidade: "Outra",
    participantes: 25,
    situacao: "Cancelada",
    motivo: "Evento adiado pela organização",
  },
  {
    id: "r6",
    data: "2026-03-18",
    sala: "BPRI-T-05",
    turno: "Tarde",
    faixas: [3, 4],
    responsavel: "Coordenação de Letras",
    finalidade: "Aula extra",
    participantes: 30,
    situacao: "Ativa",
  },
  {
    id: "r7",
    data: "2026-04-08",
    sala: "BINF-1-02",
    turno: "Noite",
    faixas: [1, 2],
    responsavel: "Igor Fontes, docente",
    finalidade: "Reposição",
    participantes: 30,
    situacao: "Ativa",
  },
  {
    id: "r8",
    data: "2026-04-29",
    sala: "BPRI-2-20",
    turno: "Manhã",
    faixas: [1, 2, 3],
    responsavel: "Núcleo de Acessibilidade",
    finalidade: "Evento",
    participantes: 42,
    situacao: "Ativa",
  },
  {
    id: "r9",
    data: "2026-05-06",
    sala: "BEDI-T-06",
    turno: "Manhã",
    faixas: [4, 5],
    responsavel: "Coordenação de Edificações",
    finalidade: "Outra",
    participantes: 20,
    situacao: "Ativa",
  },
  {
    id: "r10",
    data: "2026-05-13",
    sala: "BPRI-1-17",
    turno: "Noite",
    faixas: [3, 4],
    responsavel: "Grêmio estudantil",
    finalidade: "Outra",
    participantes: 35,
    situacao: "Ativa",
  },
  {
    id: "r11",
    data: "2026-06-10",
    sala: "BQUI-1-13",
    turno: "Manhã",
    faixas: [1, 2],
    responsavel: "Coordenação de Química",
    finalidade: "Evento",
    participantes: 40,
    situacao: "Ativa",
  },
  {
    id: "r12",
    data: "2026-06-17",
    sala: "BPRI-1-11",
    turno: "Tarde",
    faixas: [1, 2],
    responsavel: "Clara Menezes, docente",
    finalidade: "Reposição",
    participantes: 38,
    situacao: "Ativa",
  },
  {
    id: "r13",
    data: "2026-03-04",
    sala: "BINF-T-02",
    turno: "Tarde",
    faixas: [5, 6],
    responsavel: "Coordenação de Informática",
    finalidade: "Outra",
    participantes: 15,
    situacao: "Cancelada",
    motivo: "Reunião remarcada",
  },
  {
    id: "r14",
    data: "2026-04-14",
    sala: "BPRI-1-04",
    turno: "Manhã",
    faixas: [3, 4],
    responsavel: "Coordenação de Edificações",
    finalidade: "Aula extra",
    participantes: 25,
    situacao: "Ativa",
  },
]

export const tiposExcecao = [
  "Turma fora numa data",
  "Aula que não vai ocorrer",
] as const
export type TipoExcecao = (typeof tiposExcecao)[number]

export type Excecao = {
  id: string
  data: string
  /** Código da turma como se lê na tela ("912C"). */
  turma: string
  turno: Turno
  tipo: TipoExcecao
  /** Faixas 1-based; vazia quando `aTurnoTodo` — é o turno inteiro da turma. */
  faixas: number[]
  aTurnoTodo: boolean
  motivo: string
}

/** Exceções já registradas no semestre. */
export const excecoes: Excecao[] = [
  {
    id: "e1",
    data: "2026-05-20",
    turma: "911C",
    turno: "Manhã",
    tipo: "Turma fora numa data",
    faixas: [],
    aTurnoTodo: true,
    motivo: "Visita técnica",
  },
  {
    id: "e2",
    data: "2026-04-08",
    turma: "912C",
    turno: "Manhã",
    tipo: "Aula que não vai ocorrer",
    faixas: [2],
    aTurnoTodo: false,
    motivo: "Docente em capacitação",
  },
  {
    id: "e3",
    data: "2026-04-14",
    turma: "211C",
    turno: "Manhã",
    tipo: "Turma fora numa data",
    faixas: [],
    aTurnoTodo: true,
    motivo: "Visita técnica a canteiro de obras",
  },
  {
    id: "e4",
    data: "2026-05-27",
    turma: "8º P de Letras",
    turno: "Noite",
    tipo: "Turma fora numa data",
    faixas: [],
    aTurnoTodo: true,
    motivo: "Participação em congresso",
  },
  {
    id: "e5",
    data: "2026-06-03",
    turma: "721C",
    turno: "Tarde",
    tipo: "Aula que não vai ocorrer",
    faixas: [3, 4],
    aTurnoTodo: false,
    motivo: "Docente em banca de concurso",
  },
]
