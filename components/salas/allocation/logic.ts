import { gradeDaTurma } from "../classes/detail-logic"
import { cursoPadrao, porCurso } from "../classes/detail-data"
import type { Turma } from "../classes/classes-data"
import { destinacoesAtuais, usosFixosAtuais } from "../uses/uses-store"
import { limiteSobra, type Sala } from "./rooms-data"
import { rotuloData } from "../calendar/calendar-logic"
import { salasAtuais } from "../registry/registry-store"

/**
 * Regra da tela de alocação, pura: dada a turma, os filtros e as outras turmas,
 * quais salas servem, em que ordem, e por que algumas ficaram fora.
 *
 * A ocupação de uma sala não vem de cadastro à parte — é o que as grades das
 * outras turmas do mesmo turno dizem: se outra turma tem aquela sala de
 * referência em um horário, a sala está tomada naquele horário.
 */

export type FiltroSalas = {
  /** "" = todos os blocos. */
  bloco: string
  /** null = qualquer capacidade. */
  cadeiras: number | null
  /** Itens de vistoria que precisam estar funcionando. */
  itens: string[]
}

export const filtroSalasPadrao: FiltroSalas = {
  bloco: "",
  cadeiras: null,
  itens: [],
}

export type CandidataSala = {
  sala: Sala
  /** Faixas da turma em que a sala está livre. */
  livres: number
  /** Aulas da turma que acontecem na sala de referência. */
  total: number
  doBloco: boolean
  cabe: boolean
  /** Menos alunos do que metade das cadeiras: sobra de sala. */
  sobra: boolean
  /** A sala é do curso — não um impedimento, um ponto a favor. */
  destinada: boolean
  /** A turma usava esta sala antes desta sessão — merece ser dita na tela. */
  anterior: boolean
  /** Vazio = entra nas sugestões. Cada item é um motivo de estar fora. */
  fora: string[]
}

export function defeitosDaSala(sala: Sala): string[] {
  return Object.entries(sala.itens)
    .filter(([, funciona]) => !funciona)
    .map(([nome]) => nome)
}

/**
 * Quantas aulas da turma acontecem na sala de referência e quantas ficam em
 * laboratório ou fora da sala. É o que a tela escreve antes de listar sala: nem
 * toda aula da grade compete por sala.
 */
export function contarAulasDaTurma(turma: Turma): {
  naSala: number
  foraDaSala: number
} {
  const aulas = gradeDaTurma(turma)
  return {
    naSala: aulas.filter((a) => a.tipo === "referencia").length,
    foraDaSala: aulas.filter((a) => a.tipo !== "referencia").length,
  }
}

function blocoCodigoDoCurso(curso: string): string {
  return (porCurso[curso] ?? cursoPadrao).blocoCodigo
}

/**
 * Horários em que outra turma do mesmo turno já ocupa a sala. É a mesma régua
 * que a alocação usa para contar faixa livre e que a grade usa para dizer se a
 * aula nova tem onde acontecer.
 */
export function horariosOcupados(
  codigo: string,
  turma: Turma,
  todasAsTurmas: Turma[],
): Set<string> {
  const ocupados = new Set<string>()
  for (const outra of todasAsTurmas) {
    if (outra.id === turma.id || outra.turno !== turma.turno || outra.sala !== codigo) {
      continue
    }
    for (const aula of gradeDaTurma(outra)) {
      if (aula.tipo === "referencia") ocupados.add(`${aula.dia}-${aula.periodo}`)
    }
  }
  return ocupados
}

/**
 * Candidatas a sala de referência da turma, já na ordem de exibição: primeiro as
 * sem impedimento, depois — quando alguém pede "Todas as salas" — as que têm,
 * cada uma com o motivo escrito.
 */
export function salasParaTurma(
  turma: Turma,
  filtro: FiltroSalas,
  todasAsTurmas: Turma[],
): CandidataSala[] {
  const quantidade = turma.alunos ?? null
  const aulasNaSala = gradeDaTurma(turma).filter((a) => a.tipo === "referencia")

  return salasAtuais()
    .filter(
      (s) =>
        s.situacao === "Ativa" &&
        s.tipo === "Sala convencional" &&
        s.codigo !== turma.sala &&
        (!filtro.bloco || s.bloco === filtro.bloco) &&
        (filtro.cadeiras === null || (s.cadeiras ?? 0) >= filtro.cadeiras) &&
        filtro.itens.every((item) => s.itens[item] !== false),
    )
    .map((s) => {
      const ocupados = horariosOcupados(s.codigo, turma, todasAsTurmas)
      const tomadas = aulasNaSala.filter((a) =>
        ocupados.has(`${a.dia}-${a.periodo}`),
      ).length
      /* O que a sessão registrou em Usos fixos vale antes de sugerir a sala. */
      const destinacao = destinacoesAtuais().find(
        (d) => d.sala === s.codigo && d.turno === turma.turno,
      )
      const usoFixo = usosFixosAtuais().find(
        (u) => u.sala === s.codigo && u.turno === turma.turno,
      )

      const fora: string[] = []
      if (usoFixo) fora.push(`uso fixo no turno: ${usoFixo.atividade}`)
      if (destinacao && destinacao.curso !== turma.curso)
        fora.push(`destinada a ${destinacao.curso}`)
      if (s.indisponivel)
        fora.push(
          `indisponível de ${rotuloData(s.indisponivel.de)} a ${rotuloData(s.indisponivel.ate)}`,
        )

      const livres = aulasNaSala.length - tomadas
      if (!livres) fora.push("sem nenhuma faixa de horário livre")

      return {
        sala: s,
        livres,
        total: aulasNaSala.length,
        doBloco: blocoCodigoDoCurso(turma.curso) === s.bloco,
        cabe: s.cadeiras !== null && quantidade !== null && s.cadeiras >= quantidade,
        sobra:
          s.cadeiras !== null &&
          quantidade !== null &&
          quantidade < limiteSobra * s.cadeiras,
        destinada: Boolean(destinacao && destinacao.curso === turma.curso),
        anterior: turma.salaAnterior === s.codigo,
        fora,
      }
    })
    .sort(
      (a, b) =>
        Number(a.fora.length > 0) - Number(b.fora.length > 0) ||
        Number(b.livres === b.total) - Number(a.livres === a.total) ||
        Number(b.doBloco) - Number(a.doBloco) ||
        Number(b.cabe) - Number(a.cabe) ||
        Number(a.sobra) - Number(b.sobra) ||
        Math.abs((a.sala.cadeiras ?? 99) - (quantidade ?? 0)) -
          Math.abs((b.sala.cadeiras ?? 99) - (quantidade ?? 0)),
    )
}

export function contarSugestoes(candidatas: CandidataSala[]) {
  const sugestoes = candidatas.filter((c) => c.fora.length === 0)
  return { sugestoes, fora: candidatas.length - sugestoes.length }
}

/**
 * O que a mudança de sala alcança a partir de uma data. Reserva, exceção e
 * encaixe ainda não existem no sistema, então nada é afetado — a tela diz isso
 * em vez de inventar uma lista de impactos.
 */
export function usosAfetados(): string[] {
  return []
}
