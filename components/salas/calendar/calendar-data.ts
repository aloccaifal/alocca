/**
 * Dados do calendário letivo.
 *
 * As telas de Salas (Agenda, Salas livres, Reservas, Mapa, Uso) todas respondem
 * à pergunta "o que acontece nesta sala, neste dia, nesta faixa". O que decide a
 * resposta, além do horário e da alocação, é o calendário: os dias em que não há
 * aula e a data de referência a partir da qual se escreve "hoje".
 */

/** O "hoje" do protótipo. Antes dele a agenda é só consulta; depois, se escreve. */
export const DATA_HOJE = "2026-04-15"

/** O calendário aceita o semestre do protótipo: 09/02/2026 a 10/07/2026. */
export const PRIMEIRO_DIA_LETIVO = "2026-02-09"
export const ULTIMO_DIA_LETIVO = "2026-07-10"

export type DiaSemAula = {
  /** ISO `aaaa-mm-dd`. */
  data: string
  motivo: string
}

/**
 * Feriados e pontos facultativos do semestre. Na data, a sala fica livre para
 * reserva, mas não há aula regular.
 */
export const diasSemAula: DiaSemAula[] = [
  { data: "2026-02-16", motivo: "Carnaval" },
  { data: "2026-02-17", motivo: "Carnaval" },
  { data: "2026-04-03", motivo: "Sexta-feira Santa" },
  { data: "2026-04-21", motivo: "Tiradentes" },
  { data: "2026-05-01", motivo: "Dia do Trabalho" },
  { data: "2026-06-04", motivo: "Corpus Christi" },
]

/** Textos do "(i)" de cada tela, uma frase por conceito. */
export const explicacoesSalas = {
  agenda:
    "Cada faixa vem do horário oficial e da alocação do semestre. O que for diferente só naquele dia — aula que não ocorre, turma fora, troca de sala — é eventualidade, e se registra aqui.",
  eventualidade:
    "Eventualidade muda uma ocorrência só naquela data. Ela não reescreve o horário oficial: no dia seguinte a aula volta à sala e à faixa de sempre.",
  salaLivre:
    "Sala livre é a que não tem aula, uso fixo, destinação a outro curso nem reserva na faixa pedida. Capacidade e itens vêm da última vistoria.",
  reserva:
    "Reserva toma a sala em faixas de um dia só. Ela não muda a alocação da turma: se a sala é de referência de uma turma, a aula acontece em outro lugar naquele horário.",
  mapa:
    "O mapa é a alocação do semestre vista por sala e faixa. É o que o campus consulta; mudar uma sala aqui muda onde a turma aula o semestre todo.",
  uso:
    "Ocupação é a fração das faixas do turno que têm aula, reserva ou uso fixo. Aproveitamento compara os alunos da aula com as cadeiras da sala.",
}
