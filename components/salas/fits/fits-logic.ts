/**
 * Regras da tela de Encaixes.
 *
 * Uma aula sem sala precisa de sala só naquelas faixas de horário — não no turno
 * inteiro. É aqui que se decide quais salas podem recebê-la, o que deixa uma
 * sala de fora e em que ordem elas aparecem.
 */

import type { Sala } from "../allocation/rooms-data"
import { defeitosDaSala } from "../allocation/logic"
import { horariosPorTurno } from "../classes/detail-data"
import { gradeDaTurma } from "../classes/detail-logic"
import type { Turma } from "../classes/classes-data"
import { blocosAtuais, salasAtuais } from "../registry/registry-store"
import { destinacaoDaSala, usoFixoDaSala } from "../uses/uses-store"
import {
  aulasSemSala,
  turmaDaAula,
  type AulaEncaixe,
  type AulaSemSalaBase,
} from "./fits-data"

export type FiltroEncaixe = {
  /** Sigla do bloco; "" = todos os blocos. */
  bloco: string
  /** Só salas com cadeiras para a quantidade de alunos da aula. */
  cabe: boolean
  /** Itens que a aula precisa encontrar funcionando na sala. */
  itens: string[]
}

export const filtroEncaixePadrao: FiltroEncaixe = {
  bloco: "",
  cabe: false,
  itens: [],
}

export type CandidataEncaixe = {
  sala: Sala
  /** O que a capacidade da sala diz sobre a quantidade de alunos da aula. */
  capacidade: "comporta" | "acima" | "desconhecida"
  /** Itens de vistoria com defeito — a sala está livre, mas a tela avisa. */
  defeitos: string[]
  /** Curso a quem a sala está destinada no turno, quando está. */
  destinacao: string | null
}

export type CandidatasEncaixe = {
  /** Salas que passam pelos filtros, na ordem de exibição. */
  lista: CandidataEncaixe[]
  /** Salas livres naquelas faixas antes dos filtros — a tela mostra "de N". */
  total: number
}

/** A aula é dita pelo código da turma, ou pelo próprio nome quando não há turma. */
export function nomeDaAula(aula: AulaSemSalaBase): string {
  return aula.turma ?? aula.nome ?? aula.disciplina
}

/** "1ª e 2ª" — como o protótipo escreve faixas seguidas. */
function rotuloFaixas(faixas: number[]): string {
  return faixas.map((f) => `${f}ª`).join(" e ")
}

/** "quinta-feira, 1ª e 2ª aula da tarde" — o mesmo texto da tela de pendências. */
export function rotuloQuando(aula: AulaSemSalaBase): string {
  return `${aula.dia.toLowerCase()}-feira, ${rotuloFaixas(aula.faixas)} aula da ${aula.turno.toLowerCase()}`
}

/** Cada aula tem 50 minutos; o fim é o que falta para a tela dizer a faixa inteira. */
function fimDaFaixa(horario: string): string {
  const [hora, minuto] = horario.split("h").map(Number)
  const total = hora * 60 + minuto + 50
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, "0")}`
}

/** "7h50 às 8h40" para cada faixa da aula. */
export function horariosDaAula(aula: AulaSemSalaBase): string {
  return aula.faixas
    .map((faixa) => {
      const inicio = horariosPorTurno[aula.turno].find((f) => f.periodo === faixa)
      return inicio ? `${inicio.horario} às ${fimDaFaixa(inicio.horario)}` : ""
    })
    .filter(Boolean)
    .join("; ")
}

/** Alunos considerados: os da própria aula, senão os da turma dela. */
export function alunosDaAula(aula: AulaSemSalaBase, turmas: Turma[]): number | null {
  if (aula.alunos !== null) return aula.alunos
  return turmaDaAula(aula, turmas)?.alunos ?? null
}

/**
 * As aulas sem sala que a tela lista: as que o horário já anunciou e as que a
 * pessoa escreveu nesta sessão, cada uma com a sala que a sessão já deu a ela.
 */
export function aulasParaEncaixe(
  turmas: Turma[],
  salasDadas: Record<string, string>,
): AulaEncaixe[] {
  const escritas: AulaSemSalaBase[] = turmas.flatMap((turma) =>
    (turma.aulasSemSala ?? []).map((aula) => ({
      id: aula.id,
      turma: turma.codigo,
      nome: null,
      disciplina: aula.disciplina,
      turno: aula.turno,
      dia: aula.dia,
      faixas: [...aula.faixas],
      motivo: aula.motivo as AulaEncaixe["motivo"],
      alunos: aula.alunos,
    })),
  )

  return [...aulasSemSala, ...escritas].map((aula) => ({
    ...aula,
    sala: salasDadas[aula.id] ?? null,
  }))
}

/**
 * Faixas ocupadas de uma sala num turno: as aulas das turmas que a têm como
 * referência e os encaixes já dados a outras aulas — uma sala não recebe duas
 * aulas na mesma faixa.
 */
function faixasOcupadas(
  codigo: string,
  turno: string,
  turmas: Turma[],
  salasDadas: Record<string, string>,
): Set<string> {
  const ocupadas = new Set<string>()

  for (const turma of turmas) {
    if (turma.turno !== turno || turma.sala !== codigo) continue
    for (const aula of gradeDaTurma(turma)) {
      if (aula.tipo === "referencia") ocupadas.add(`${aula.dia}-${aula.periodo}`)
    }
  }

  for (const aula of aulasParaEncaixe(turmas, salasDadas)) {
    if (aula.sala !== codigo || aula.turno !== turno) continue
    for (const faixa of aula.faixas) ocupadas.add(`${aula.dia}-${faixa}`)
  }

  return ocupadas
}

/**
 * Salas que podem receber a aula: ativas, disponíveis, do tipo que a aula
 * precisa, sem uso fixo no turno e livres em todas as faixas dela. A ordem põe
 * primeiro a cuja capacidade chega mais perto da quantidade de alunos.
 */
export function salasParaEncaixe(
  aula: AulaSemSalaBase & { sala?: string | null },
  filtro: FiltroEncaixe,
  turmas: Turma[],
  salasDadas: Record<string, string> = {},
): CandidatasEncaixe {
  const alunos = alunosDaAula(aula, turmas)
  const laboratorio = /laborat/i.test(aula.disciplina)

  const candidatas = salasAtuais()
    .filter((s) => {
      if (s.situacao !== "Ativa" || s.indisponivel) return false
      if (usoFixoDaSala(s.codigo, aula.turno)) return false
      if (laboratorio) {
        if (s.tipo !== "Laboratório" && s.bloco !== "BQUI") return false
      } else if (s.tipo !== "Sala convencional") {
        return false
      }
      const ocupadas = faixasOcupadas(s.codigo, aula.turno, turmas, salasDadas)
      return (
        aula.sala === s.codigo ||
        aula.faixas.every((f) => !ocupadas.has(`${aula.dia}-${f}`))
      )
    })
    .map((s) => {
      const capacidade: CandidataEncaixe["capacidade"] =
        s.cadeiras === null
          ? "desconhecida"
          : alunos === null
            ? "desconhecida"
            : s.cadeiras >= alunos
              ? "comporta"
              : "acima"
      return {
        sala: s,
        capacidade,
        defeitos: defeitosDaSala(s),
        destinacao: destinacaoDaSala(s.codigo, aula.turno)?.curso ?? null,
      }
    })
    .sort(
      (a, b) =>
        Math.abs((a.sala.cadeiras ?? 99) - (alunos ?? 30)) -
        Math.abs((b.sala.cadeiras ?? 99) - (alunos ?? 30)),
    )

  const lista = candidatas.filter(
    (c) =>
      (!filtro.bloco || c.sala.bloco === filtro.bloco) &&
      (!filtro.cabe || c.sala.cadeiras === null || c.sala.cadeiras >= (alunos ?? 0)) &&
      filtro.itens.every((item) => c.sala.itens[item] !== false),
  )

  return { lista, total: candidatas.length }
}

/** Nome do bloco para a tela, a partir da sigla que o fixture usa. */
export function nomeDoBloco(sigla: string): string {
  return blocosAtuais()[sigla] ?? sigla
}
