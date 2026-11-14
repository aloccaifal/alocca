/**
 * Textos e escolhas da Agenda acadêmica.
 *
 * A agenda é a única tela onde uma aula pode ser desmentida num dia só. As
 * quatro escolhas abaixo são o que existe para isso; cada uma diz o que faz com
 * a sala, porque é isso que a pessoa está decidindo.
 */

import type { TipoCelula } from "../calendar/occupancy-logic"

export const descricaoAgenda =
  "Calendário real de cada dia, gerado pelo horário oficial e pela alocação, com as eventualidades. Clique numa aula ou faixa para ver ou registrar uma eventualidade."

/** O que cada escolha faz com a aula daquele dia. */
export const tiposEventualidade = [
  {
    id: "naoocorre",
    titulo: "Esta aula não vai ocorrer",
    descricao: "Libera a sala só nesta faixa de horário.",
  },
  {
    id: "fora",
    titulo: "A turma estará fora da sala o turno todo",
    descricao: "Por exemplo, visita técnica. Libera a sala no turno.",
  },
  {
    id: "troca",
    titulo: "A aula vai para outra sala só nesta data",
    descricao: "Nas outras datas, continua na sala de sempre.",
  },
  {
    id: "rem",
    titulo: "A aula muda de data ou faixa de horário",
    descricao: "Libera esta faixa e ocupa o novo horário.",
  },
] as const

export type TipoEventualidadeEscrita = (typeof tiposEventualidade)[number]["id"]

export const rotuloEventualidadeEscrita: Record<TipoEventualidadeEscrita, string> = {
  naoocorre: "Aula que não vai ocorrer",
  fora: "Turma fora numa data",
  troca: "Troca de sala numa data",
  rem: "Remanejamento de aula",
}

/** Legenda da grade: o que cada cor de célula quer dizer. */
export const legendaAgenda = [
  "Aula",
  "Reserva",
  "Uso fixo",
  "Exceção",
  "Turma fora",
  "Faixa livre",
] as const

/** O que se lê ao lado da célula quando ela não é de aula. */
export const rotuloTipoCelula: Record<TipoCelula, string> = {
  livre: "Faixa livre",
  aula: "Aula",
  vaga: "Aula vaga",
  fora: "Turma fora da sala",
  fixo: "Uso fixo no turno",
  reserva: "Reserva",
  excecao: "Eventualidade na data",
  indisponivel: "Sala indisponível",
  "sem-aula": "Dia sem aula",
}
