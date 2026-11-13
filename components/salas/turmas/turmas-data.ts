/**
 * Dados das turmas do semestre (Figma 110:2).
 *
 * As dez primeiras são o que o protótipo desenha na página 1, na ordem em que
 * aparece — que não é alfabética: o protótipo lista as turmas da manhã de cada
 * curso antes das da tarde. As onze seguintes compõem o resto das 21 que a
 * própria tela anuncia ("21 turmas", "Página 1 de 3"); foram escritas para não
 * contradizer as pendências de 170:2, que citam várias dessas turmas.
 */

export type Turno = "Manhã" | "Tarde" | "Noite"

/** Ordem de turno do protótipo — não é alfabética ("Manhã" vem antes de "Tarde"). */
export const ordemTurno: Turno[] = ["Manhã", "Tarde", "Noite"]

/** Situação da sala de referência: é o que o badge mostra e o filtro oferece. */
export type Situacao = "alocada" | "sem-sala"

export type Turma = {
  id: string
  /** Código como se lê na tela: "911C". */
  codigo: string
  /** Turma que entrou pelo ingresso do semestre; o protótipo põe chip. */
  ingresso: boolean
  curso: string
  /** "Técnico" etc. Ausente quando o protótipo não diz o nível do curso. */
  nivel?: string
  turno: Turno
  /**
   * Alunos considerados para casar a turma com uma sala. Ausente quando ainda
   * não se sabe — é a pendência "sem estimativa", não um zero disfarçado.
   */
  alunos?: number
  /** Sala de referência; ausente = turma sem sala. */
  sala?: string
  /** Cadeiras da sala de referência. */
  cadeiras?: number
}

export const turmas: Turma[] = [
  // ─── página 1: exatamente o protótipo, na ordem dele ─────────────────────
  {
    id: "911c-manha",
    codigo: "911C",
    ingresso: true,
    curso: "Desenvolvimento de Sistemas",
    nivel: "Técnico",
    turno: "Manhã",
    alunos: 40,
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
    cadeiras: 40,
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
    cadeiras: 40,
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
    cadeiras: 40,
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
    cadeiras: 36,
  },
  {
    id: "913c-manha",
    codigo: "913C",
    ingresso: false,
    curso: "Desenvolvimento de Sistemas",
    nivel: "Técnico",
    turno: "Manhã",
    alunos: 33,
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
    cadeiras: 40,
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
    cadeiras: 40,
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
    cadeiras: 30,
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
    cadeiras: 42,
  },

  // ─── páginas 2 e 3: compostas, coerentes com as pendências ───────────────
  {
    // pendência: "Cálculo, terça-feira, 3ª aula da manhã" sem sala avulsa
    id: "311c-manha",
    codigo: "311C",
    ingresso: false,
    curso: "Edificações",
    nivel: "Técnico",
    turno: "Manhã",
    alunos: 28,
    sala: "BPRI-1-07",
    cadeiras: 30,
  },
  {
    id: "922c-tarde",
    codigo: "922C",
    ingresso: true,
    curso: "Desenvolvimento de Sistemas",
    nivel: "Técnico",
    turno: "Tarde",
    alunos: 36,
    sala: "BPRI-1-06",
    cadeiras: 40,
  },
  {
    // pendência: Cálculo com 45 alunos na BPRI-2-17, que tem 40 cadeiras
    id: "3p-eng-civil-noite",
    codigo: "3º P de Engenharia Civil",
    ingresso: false,
    curso: "Engenharia Civil",
    turno: "Noite",
    alunos: 45,
    sala: "BPRI-2-17",
    cadeiras: 40,
  },
  {
    // pendências: sem sala à noite, e sem estimativa até as chamadas do SISU
    id: "1p-gestao-turismo-noite",
    codigo: "1º P de Gestão de Turismo",
    ingresso: true,
    curso: "Gestão de Turismo",
    turno: "Noite",
  },
  {
    // pendência: BPRI-2-05 também ocupada pelo projeto de extensão da noite
    id: "8p-letras-noite",
    codigo: "8º P de Letras",
    ingresso: false,
    curso: "Letras",
    turno: "Noite",
    alunos: 22,
    sala: "BPRI-2-05",
    cadeiras: 25,
  },
  {
    id: "412c-manha",
    codigo: "412C",
    ingresso: true,
    curso: "Eletrotécnica",
    nivel: "Técnico",
    turno: "Manhã",
    alunos: 34,
    sala: "BPRI-2-12",
    cadeiras: 40,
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
    cadeiras: 42,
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
    cadeiras: 35,
  },
  {
    id: "222c-tarde",
    codigo: "222C",
    ingresso: true,
    curso: "Edificações",
    nivel: "Técnico",
    turno: "Tarde",
    alunos: 36,
    sala: "BPRI-1-08",
    cadeiras: 35,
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
    cadeiras: 36,
  },
  {
    id: "422c-tarde",
    codigo: "422C",
    ingresso: true,
    curso: "Eletrotécnica",
    nivel: "Técnico",
    turno: "Tarde",
    alunos: 28,
    sala: "BPRI-2-13",
    cadeiras: 30,
  },
]

export const turmasTotal = turmas.length

/**
 * Código exibido a partir do id que vai na rota. É o que permite ao breadcrumb
 * escrever "912C" em vez do slug "912c-manha".
 */
export function codigoDaTurma(id: string): string | undefined {
  return turmas.find((t) => t.id === id)?.codigo
}

const colador = new Intl.Collator("pt-BR")

/** Cursos que aparecem nas turmas, já na ordem de exibição do filtro. */
export const cursos = [...new Set(turmas.map((t) => t.curso))].sort((a, b) =>
  colador.compare(a, b),
)

/** Turnos com pelo menos uma turma, na ordem do protótipo. */
export const turnos = ordemTurno.filter((t) => turmas.some((x) => x.turno === t))

/** A situação não é um campo solto: vem de ter ou não sala de referência. */
export function situacaoDaTurma(turma: Turma): Situacao {
  return turma.sala ? "alocada" : "sem-sala"
}

export const rotuloSituacao: Record<Situacao, string> = {
  alocada: "Alocada",
  "sem-sala": "Sem sala",
}

/**
 * Os (i) que o protótipo desenha sem escrever o texto. Compostos a partir da
 * própria legenda da tela, que já diz como a sala de referência funciona.
 */
export const explicacaoTurmas =
  "Turma é o grupo que recebe uma sala de referência no turno. As aulas herdam essa sala; laboratório e disciplina fora da sala têm sala própria."

export const explicacaoQuantidade =
  "Quantos alunos a sala precisa comportar. Antes da matrícula contada, é a estimativa da turma; sem estimativa, a célula fica vazia em vez de um zero."
