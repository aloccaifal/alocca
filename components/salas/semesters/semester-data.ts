/**
 * Os semestres do campus e o que se herda de um para o outro.
 *
 * O semestre de trabalho é o que as telas usam hoje; o semestre em preparação é o
 * próximo a entrar, e a preparação dele é o que evita refazer à mão o que já estava
 * certo: salas de referência, usos fixos, destinações, disciplinas fora da sala e
 * vistorias.
 */

export type SituacaoSemestre = "Em preparação" | "Semestre de trabalho" | "Encerrado"

export type Semestre = {
  /** "2026.1" — o código é o que se lê em toda tela. */
  codigo: string
  /** ISO `aaaa-mm-dd`. */
  inicio: string
  fim: string
  /** "2026.1/2026.2" quando os dois semestres formam o ano letivo do técnico. */
  ano: string | null
  situacao: SituacaoSemestre
  /** O que foi confirmado na preparação deste semestre; null = ainda não preparada. */
  heranca: HerancaSemestre | null
}

export type HerancaSemestre = {
  origem: string
  /** Registro escolhido em cada grupo, pelo rótulo que a tela mostra. */
  escolhas: Record<string, string[]>
  /** O que ficou de fora, e por quê. */
  recusas: { registro: string; motivo: string }[]
  em: string
}

export const SEMESTRE_DE_TRABALHO = "2026.1"

export const semestresIniciais: Semestre[] = [
  { codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18", ano: null, situacao: "Em preparação", heranca: null },
  { codigo: SEMESTRE_DE_TRABALHO, inicio: "2026-02-09", fim: "2026-07-10", ano: "2026.1/2026.2", situacao: "Semestre de trabalho", heranca: null },
  { codigo: "2025.2", inicio: "2025-08-04", fim: "2025-12-19", ano: "2025.1/2025.2", situacao: "Encerrado", heranca: null },
  { codigo: "2025.1", inicio: "2025-02-10", fim: "2025-07-11", ano: "2025.1/2025.2", situacao: "Encerrado", heranca: null },
]

/** O que se herda, na ordem em que a preparação apresenta. */
export const gruposHeranca = [
  { chave: "turmas", rotulo: "Salas de referência do técnico" },
  { chave: "usosFixos", rotulo: "Usos fixos não letivos" },
  { chave: "destinacoes", rotulo: "Destinações de salas" },
  { chave: "disciplinasFora", rotulo: "Disciplinas fora da sala" },
  { chave: "vistorias", rotulo: "Vistorias das salas" },
] as const

export type GrupoHeranca = (typeof gruposHeranca)[number]["chave"]

export const explicacoesSemestres = {
  tela:
    "O semestre de trabalho é o que as telas usam hoje. O semestre em preparação é o próximo a entrar, e a preparação dele traz o que já estava certo no anterior.",
  anoLetivo:
    "Par de semestres seguidos em que vale a alocação das turmas do técnico. A sala de referência escolhida no primeiro semestre continua no segundo.",
  diaSemAula:
    "Feriado, ponto facultativo ou dia em que o campus não tem aula. Na data, a sala fica livre para reserva e a grade regular não acontece.",
  exclusao:
    "O semestre de trabalho não se exclui, e semestre encerrado fica no histórico de vistorias, mapas e indicadores.",
  heranca:
    "Nada entra sozinho: a preparação mostra registro por registro o que existe no semestre anterior, e o que não pode entrar — sala desativada, sala indisponível, sala já tomada — fica de fora com o motivo.",
}
