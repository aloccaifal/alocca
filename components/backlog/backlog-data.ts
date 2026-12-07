export type TomPendencia = "erro" | "alerta"

export type TipoPendenciaId =
  | "turma-sem-sala"
  | "acima-capacidade"
  | "aula-sem-sala"
  | "laboratorio-sem-sala"
  | "conflito-horario"
  | "eventualidade-sem-ocorrencia"
  | "sem-estimativa"

export type TipoPendencia = {
  id: TipoPendenciaId

  rotulo: string
  tom: TomPendencia
}

export type Turno = "Manhã" | "Tarde" | "Noite"

export const ordemTurno: Turno[] = ["Manhã", "Tarde", "Noite"]

export type Pendencia = {
  id: string
  tipo: TipoPendenciaId

  turma: string

  detalhe: string

  curso: string | null
  turno: Turno

  /** Onde resolver. Sem isto, a lista de turmas. */
  href?: string
}

export const tipos: TipoPendencia[] = [
  { id: "turma-sem-sala", rotulo: "Turma sem sala", tom: "erro" },
  { id: "acima-capacidade", rotulo: "Acima da capacidade", tom: "erro" },
  { id: "aula-sem-sala", rotulo: "Aula sem sala", tom: "alerta" },
  { id: "laboratorio-sem-sala", rotulo: "Laboratório sem sala", tom: "alerta" },
  {
    id: "conflito-horario",
    rotulo: "Conflito com a nova versão do horário",
    tom: "alerta",
  },
  {
    id: "eventualidade-sem-ocorrencia",
    rotulo: "Eventualidade sem ocorrência",
    tom: "alerta",
  },
  { id: "sem-estimativa", rotulo: "Sem estimativa de alunos", tom: "alerta" },
]

/** O tipo que vem na URL (`?tipo=`), como os números da Início mandam (RF059); o resto não filtra. */
export function tipoDaBusca(valor: string | string[] | undefined): TipoPendenciaId | undefined {
  return tipos.find((t) => t.id === valor)?.id
}

/** A lista de pendências já filtrada pelo tipo (RF059). */
export const hrefDasPendenciasDoTipo = (tipo: TipoPendenciaId) => `/alocacao/pendencias?tipo=${tipo}`

export const pendencias: Pendencia[] = [
  {
    id: "turma-911c-manha",
    tipo: "turma-sem-sala",
    turma: "911C",
    detalhe: "Nenhuma sala de referência na manhã",
    curso: "Desenvolvimento de Sistemas",
    turno: "Manhã",
  },
  {
    id: "turma-913c-manha",
    tipo: "turma-sem-sala",
    turma: "913C",
    detalhe: "Nenhuma sala de referência na manhã",
    curso: "Desenvolvimento de Sistemas",
    turno: "Manhã",
  },
  {
    id: "eng-civ-3p-capacidade",
    tipo: "acima-capacidade",
    turma: "3º P de Engenharia Civil",
    detalhe: "Cálculo com 45 alunos na BPRI-2-17 (40 cadeiras)",
    curso: "Engenharia Civil",
    turno: "Noite",
  },
  {
    id: "tur-1p-noite",
    tipo: "turma-sem-sala",
    turma: "1º P de Gestão de Turismo",
    detalhe: "Nenhuma sala de referência na noite",
    curso: "Gestão de Turismo",
    turno: "Noite",
  },
  {
    id: "tur-1p-estimativa",
    tipo: "sem-estimativa",
    turma: "1º P de Gestão de Turismo",
    detalhe: "Quantidade de alunos desconhecida até as chamadas do SISU",
    curso: "Gestão de Turismo",
    turno: "Noite",
  },
  {
    id: "aula-911c-projeto",
    tipo: "aula-sem-sala",
    turma: "911C",
    detalhe: "Projeto Integrador, quinta-feira, 1ª e 2ª aula da tarde (contraturno)",
    curso: "Desenvolvimento de Sistemas",
    turno: "Tarde",
  },
  {
    id: "aula-211c-desenho",
    tipo: "aula-sem-sala",
    turma: "211C",
    detalhe: "Desenho Técnico, segunda-feira, 1ª e 2ª aula da tarde (contraturno)",
    curso: "Edificações",
    turno: "Tarde",
  },
  {
    id: "aula-reoferta-biologia",
    tipo: "aula-sem-sala",
    turma: "Reoferta de Biologia",
    detalhe: "Biologia, quarta-feira, 3ª aula da tarde (reoferta)",
    curso: null,
    turno: "Tarde",
  },
  {
    id: "aula-912c-fisica",
    tipo: "aula-sem-sala",
    turma: "912C",
    detalhe: "Física, quinta-feira, 2ª aula da manhã",
    curso: "Desenvolvimento de Sistemas",
    turno: "Manhã",
  },
  {
    id: "aula-711c-quimica",
    tipo: "aula-sem-sala",
    turma: "711C",
    detalhe:
      "Química Orgânica (laboratório), sexta-feira, 3ª e 4ª aula da tarde (contraturno)",
    curso: "Química",
    turno: "Tarde",
  },
  {
    id: "aula-922c-projeto",
    tipo: "aula-sem-sala",
    turma: "922C",
    detalhe: "Projeto Integrador, sexta-feira, 1ª e 2ª aula da tarde (contraturno)",
    curso: "Desenvolvimento de Sistemas",
    turno: "Tarde",
  },
  {
    id: "aula-311c-calculo",
    tipo: "aula-sem-sala",
    turma: "311C",
    detalhe: "Cálculo, terça-feira, 3ª aula da manhã",
    curso: "Edificações",
    turno: "Manhã",
  },
  {
    id: "conflito-411c",
    tipo: "conflito-horario",
    turma: "411C",
    detalhe: "BPRI-2-11 na versão 3 do horário e na reserva de uso fixo",

    curso: "Eletrotécnica",
    turno: "Manhã",
  },
  {
    id: "conflito-8p-letras",
    tipo: "conflito-horario",
    turma: "8º P de Letras",
    detalhe: "BPRI-2-05 também ocupada pelo projeto de extensão da noite",
    curso: "Letras",
    turno: "Noite",
  },
  {
    id: "eventualidade-reoferta-matematica",
    tipo: "eventualidade-sem-ocorrencia",
    turma: "Reoferta de Matemática",
    detalhe: "Turma aberta como eventualidade sem ocorrência cadastrada",
    curso: null,
    turno: "Noite",
  },
]

export const rotuloDoTipo = (id: TipoPendenciaId): string =>
  tipos.find((t) => t.id === id)?.rotulo ?? id

export const tomDoTipo = (id: TipoPendenciaId): TomPendencia =>
  tipos.find((t) => t.id === id)?.tom ?? "alerta"

export const explicacaoPendencias =
  "Pendência é o que impede divulgar o mapa: turma ou aula sem sala, capacidade estourada, conflito com o horário. Todas precisam ser resolvidas antes da divulgação."

export const hrefTratar = "/alocacao/turmas"
