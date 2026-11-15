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

  bloco: string

  cabe: boolean

  itens: string[]
}

export const filtroEncaixePadrao: FiltroEncaixe = {
  bloco: "",
  cabe: false,
  itens: [],
}

export type CandidataEncaixe = {
  sala: Sala

  capacidade: "comporta" | "acima" | "desconhecida"

  defeitos: string[]

  destinacao: string | null
}

export type CandidatasEncaixe = {

  lista: CandidataEncaixe[]

  total: number
}

export function nomeDaAula(aula: AulaSemSalaBase): string {
  return aula.turma ?? aula.nome ?? aula.disciplina
}

function rotuloFaixas(faixas: number[]): string {
  return faixas.map((f) => `${f}ª`).join(" e ")
}

export function rotuloQuando(aula: AulaSemSalaBase): string {
  return `${aula.dia.toLowerCase()}-feira, ${rotuloFaixas(aula.faixas)} aula da ${aula.turno.toLowerCase()}`
}

function fimDaFaixa(horario: string): string {
  const [hora, minuto] = horario.split("h").map(Number)
  const total = hora * 60 + minuto + 50
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, "0")}`
}

export function horariosDaAula(aula: AulaSemSalaBase): string {
  return aula.faixas
    .map((faixa) => {
      const inicio = horariosPorTurno[aula.turno].find((f) => f.periodo === faixa)
      return inicio ? `${inicio.horario} às ${fimDaFaixa(inicio.horario)}` : ""
    })
    .filter(Boolean)
    .join("; ")
}

export function alunosDaAula(aula: AulaSemSalaBase, turmas: Turma[]): number | null {
  if (aula.alunos !== null) return aula.alunos
  return turmaDaAula(aula, turmas)?.alunos ?? null
}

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

export function nomeDoBloco(sigla: string): string {
  return blocosAtuais()[sigla] ?? sigla
}
