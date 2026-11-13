/**
 * Conteúdo da tela Pendências (Figma 170:2).
 *
 * Fixture: as 15 pendências do protótipo moram aqui e esta é a fonte única — é
 * daqui que saem as contagens dos filtros, o badge da sidebar e a lista
 * resumida do Início (home-data.ts deriva tudo daqui em vez de copiar números).
 *
 * O protótipo desenha as 10 linhas da página 1. As outras 5 existem para fechar
 * as contagens que o próprio protótipo anuncia nos chips (7 aulas sem sala, 2
 * conflitos, 1 eventualidade): os textos delas são compostos por mim, não
 * copiados do Figma. Trocar por API real é reescrever só este arquivo.
 */

/** Tom semântico do tipo — mesmas três palavras que o Início já usa. */
export type TomPendencia = "erro" | "alerta"

export type TipoPendenciaId =
  | "turma-sem-sala"
  | "acima-capacidade"
  | "aula-sem-sala"
  | "conflito-horario"
  | "eventualidade-sem-ocorrencia"
  | "sem-estimativa"

export type TipoPendencia = {
  id: TipoPendenciaId
  /** Rótulo do chip e do badge da coluna Tipo. */
  rotulo: string
  tom: TomPendencia
}

export type Turno = "Manhã" | "Tarde" | "Noite"

/** Ordem do dia letivo — é assim que turno aparece ordenado em toda a tela. */
export const ordemTurno: Turno[] = ["Manhã", "Tarde", "Noite"]

export type Pendencia = {
  id: string
  tipo: TipoPendenciaId
  /** "911C", "3º P de Engenharia Civil" — a linha forte da célula. */
  turma: string
  /** A linha miúda: o que falta, com sala e disciplina. */
  detalhe: string
  /** `null` é turma sem curso vinculado (reoferta, eventualidade) → "—". */
  curso: string | null
  turno: Turno
}

/** Ordem de exibição dos chips — a mesma do protótipo. */
export const tipos: TipoPendencia[] = [
  { id: "turma-sem-sala", rotulo: "Turma sem sala", tom: "erro" },
  { id: "acima-capacidade", rotulo: "Acima da capacidade", tom: "erro" },
  { id: "aula-sem-sala", rotulo: "Aula sem sala", tom: "alerta" },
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
    detalhe: "Física, quarta-feira, 2ª aula da manhã",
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
    // Eletrotécnica, não Desenvolvimento: é o que o protótipo de Turmas (110:2)
    // mostra para 411C, e a mesma sala BPRI-2-11 aparece lá.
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

export const pendenciasTotal = pendencias.length

/** Cursos que aparecem no filtro, em ordem alfabética pt-BR. */
export const cursos: string[] = [
  ...new Set(
    pendencias
      .map((p) => p.curso)
      .filter((c): c is string => c !== null),
  ),
].sort(new Intl.Collator("pt-BR").compare)

/** Turnos que aparecem no filtro, na ordem do dia letivo. */
export const turnos: Turno[] = ordemTurno.filter((t) =>
  pendencias.some((p) => p.turno === t),
)

export const rotuloDoTipo = (id: TipoPendenciaId): string =>
  tipos.find((t) => t.id === id)?.rotulo ?? id

export const tomDoTipo = (id: TipoPendenciaId): TomPendencia =>
  tipos.find((t) => t.id === id)?.tom ?? "alerta"

/**
 * Texto do (i) ao lado do título. O protótipo desenha o affordance e não
 * escreve a explicação — o texto é nosso, revise se estiver errado.
 */
export const explicacaoPendencias =
  "Pendência é o que impede divulgar o mapa: turma ou aula sem sala, capacidade estourada, conflito com o horário. Todas precisam ser resolvidas antes da divulgação."

/**
 * Destino de "Resolver" e do clique na linha. Ainda não existe tela de
 * pendência individual; /alocacao/turmas é a tela real mais perto de tratar
 * qualquer uma destas linhas. Um href inventado aqui seria um 404.
 */
export const hrefTratar = "/alocacao/turmas"
