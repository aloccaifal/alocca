import { gradeDaTurma } from "../classes/detail-logic"
import { cursoPadrao, porCurso } from "../classes/detail-data"
import type { Turma } from "../classes/classes-data"
import { destinacoesAtuais, usosFixosAtuais } from "../uses/uses-store"
import { limiteSobra, type Sala } from "./rooms-data"
import { rotuloData } from "../calendar/calendar-logic"
import { salasAtuais } from "../registry/registry-store"

export type FiltroSalas = {

  bloco: string

  cadeiras: number | null

  itens: string[]
}

export const filtroSalasPadrao: FiltroSalas = {
  bloco: "",
  cadeiras: null,
  itens: [],
}

export type CandidataSala = {
  sala: Sala

  livres: number

  total: number
  doBloco: boolean
  cabe: boolean

  sobra: boolean

  destinada: boolean

  anterior: boolean

  fora: string[]
}

export function defeitosDaSala(sala: Sala): string[] {
  return Object.entries(sala.itens)
    .filter(([, funciona]) => !funciona)
    .map(([nome]) => nome)
}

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

export function usosAfetados(): string[] {
  return []
}
