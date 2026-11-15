/**
 * Dados das turmas do semestre (Figma 110:2).
 *
 * As dez primeiras são o que o protótipo desenha na página 1, na ordem em que
 * aparece — que não é alfabética: o protótipo lista as turmas da manhã de cada
 * curso antes das da tarde. As onze seguintes compõem o resto das 21 que a
 * própria tela anuncia ("21 turmas", "Página 1 de 3"); foram escritas para não
 * contradizer as pendências de 170:2, que citam várias dessas turmas.
 */

import { limiteSobra } from "../allocation/rooms-data"
import { salaAtual } from "../registry/registry-store"
import type { Dia } from "./detail-data"

export type Turno = "Manhã" | "Tarde" | "Noite"

/**
 * O que a pessoa escreve sobre uma aula da grade. É o que fica da aula quando o
 * horário oficial não a tinha — a sala onde acontece é escolhida ali, não
 * deduzida depois.
 */
export type AulaManual = {
  disciplina: string
  docente: string
  /** null = a disciplina não tem quantidade própria; vale a da turma. */
  alunos: number | null
  /** "referencia", "fora", ou o código do laboratório onde a aula acontece. */
  local: string
}

/**
 * Uma aula que ficou sem sala: espera Encaixes, mas já foi dita. Guarda a faixa
 * de horário em que ela acontece, porque é ela que decide quais salas recebem a
 * aula na tela de Encaixes.
 */
export type AulaSemSalaEscrita = {
  id: string
  disciplina: string
  /** "quinta-feira, 6ª aula da noite" — como a tela de pendências escreve. */
  quando: string
  motivo: string
  turno: Turno
  dia: Dia
  /** Faixas do turno, 1-based, como a grade numera. */
  faixas: number[]
  /** Alunos considerados; null = vale a quantidade da turma. */
  alunos: number | null
}

/** Ordem de turno do protótipo — não é alfabética ("Manhã" vem antes de "Tarde"). */
export const ordemTurno: Turno[] = ["Manhã", "Tarde", "Noite"]

/** Situação da sala de referência: é o que o badge mostra e o filtro oferece. */
export type Situacao =
  | "sem-sala"
  | "sem-estimativa"
  | "acima-capacidade"
  | "sobra-cadeiras"
  | "alocada"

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
  /**
   * Sala que a turma tinha antes desta sessão. É o que permite dizer "a sala
   * nova vale a partir de hoje; antes, a turma continuava na outra".
   */
  salaAnterior?: string
  /**
   * Quantos dias a grade do turno desloca para esta turma. Sem isso, toda turma
   * do turno teria aula nos mesmos horários e a alocação veria qualquer sala
   * tomada inteira. 0 é a grade como o protótipo a desenha (912C).
   */
  variacao?: number
  /**
   * Aulas que a pessoa escreveu nesta sessão, por faixa ("Quinta-6"). O que não
   * está aqui vem do horário oficial; null é a aula que foi excluída e deixou a
   * faixa vaga.
   */
  gradeEditada?: Record<string, AulaManual | null>
  /** Aulas fora da grade do turno: contraturno ou faixa em que a sala estava tomada. */
  aulasSemSala?: AulaSemSalaEscrita[]
  /**
   * Sala escolhida para uma disciplina só. Vale mesmo quando a sala de referência
   * muda — é o ajuste de quem sabe que aquela disciplina tem mais alunos.
   */
  ajustes?: Record<string, string>
  /** Quantidade de alunos de uma disciplina, quando difere da turma. */
  qtdDisciplina?: Record<string, number>
  /** Docente da disciplina, escrito nesta sessão. */
  docentes?: Record<string, string>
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
    // pendência: Cálculo com 45 alunos na BPRI-2-17, que tem 40 cadeiras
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
    // pendências: sem sala à noite, e sem estimativa até as chamadas do SISU
    id: "1p-gestao-turismo-noite",
    codigo: "1º P de Gestão de Turismo",
    ingresso: true,
    curso: "Gestão de Turismo",
    turno: "Noite",
    variacao: 2,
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

/**
 * Cadeiras da sala de referência. Vem do cadastro da sala, nunca da turma:
 * copiar a capacidade para o registro da turma é o que faz uma tela dizer 40 e
 * outra dizer 25 sobre a mesma sala.
 */
export function cadeirasDaTurma(turma: Turma): number | null {
  if (!turma.sala) return null
  return salaAtual(turma.sala)?.cadeiras ?? null
}

/**
 * Situação da turma, derivada do que ela tem: sem sala é o mais grave; sem
 * estimativa não dá para dizer nada sobre a sala; acima da capacidade e sobra de
 * cadeiras são as duas formas de a sala errada estar ocupada.
 */
export function situacaoDaTurma(turma: Turma): Situacao {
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

/** Cor do selo: o vermelho é o que impede a divulgação do mapa. */
export const tomSituacao: Record<Situacao, "critico" | "atencao" | "info" | "ok"> = {
  "sem-sala": "critico",
  "acima-capacidade": "critico",
  "sem-estimativa": "atencao",
  "sobra-cadeiras": "info",
  alocada: "ok",
}

/**
 * Os (i) que o protótipo desenha sem escrever o texto. Compostos a partir da
 * própria legenda da tela, que já diz como a sala de referência funciona.
 */
export const explicacaoTurmas =
  "Turma é o grupo que recebe uma sala de referência no turno. As aulas herdam essa sala; laboratório e disciplina fora da sala têm sala própria."

export const explicacaoQuantidade =
  "Quantos alunos a sala precisa comportar. Antes da matrícula contada, é a estimativa da turma; sem estimativa, a célula fica vazia em vez de um zero."
