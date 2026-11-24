/**
 * Hoje no fuso do campus, como `aaaa-mm-dd`, para carimbar o que as telas em memória registram. É a data
 * real: o semestre e os prazos vêm do banco, não de uma data de referência fixa.
 */
export function hojeNoCampus(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Maceio" }).format(agora)
}


export type DiaSemAula = {

  data: string
  motivo: string
}

export const diasSemAula: DiaSemAula[] = [
  { data: "2026-02-16", motivo: "Carnaval" },
  { data: "2026-02-17", motivo: "Carnaval" },
  { data: "2026-04-03", motivo: "Sexta-feira Santa" },
  { data: "2026-04-21", motivo: "Tiradentes" },
  { data: "2026-05-01", motivo: "Dia do Trabalho" },
  { data: "2026-06-04", motivo: "Corpus Christi" },
]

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
