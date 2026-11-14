/**
 * Textos do "(i)" da tela de uso. Ficam aqui porque descrevem a conta, não a
 * tela: quem lê o número precisa poder conferir como ele foi feito.
 */
export const explicacoesUso = {
  taxaUso:
    "Quanto tempo a sala tem uso: faixas de horário com aula, uso fixo ou reserva divididas pelas faixas de horário da semana (90 por sala, nos três turnos). Turma fora da sala e aula vaga contam como faixa livre.",
  aproveitamento:
    "Quanto das cadeiras oferecidas recebe alunos. Para cada aula com sala, conta o menor valor entre a quantidade de alunos considerada e a capacidade da sala; depois divide pela soma das capacidades. Assim, alunos a mais numa sala não escondem cadeiras vazias em outra.",
  acima:
    "A quantidade de alunos considerada da turma é maior que a capacidade da sala onde ela está. A escolha é permitida, mas só é gravada com confirmação.",
  sobra:
    "A quantidade de alunos considerada da turma é menor que metade da capacidade da sala alocada: sobram cadeiras que fariam falta a turmas maiores. Não impede a alocação, só sinaliza.",
} as const

/** Os dois tipos de sala que a tela separa. */
export const tiposSala = ["Sala convencional", "Laboratório"] as const
export type TipoSala = (typeof tiposSala)[number]

export const rotuloTipoSala: Record<TipoSala, string> = {
  "Sala convencional": "Salas convencionais",
  Laboratório: "Laboratórios",
}
