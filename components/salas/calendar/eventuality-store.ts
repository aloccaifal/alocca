"use client"

import { useSyncExternalStore } from "react"

import type { Turno } from "../classes/classes-data"
import { horariosPorTurno } from "../classes/detail-data"
import { DATA_HOJE } from "./calendar-data"
import { rotuloData, rotuloFaixas } from "./calendar-logic"
import { excecoes as excecoesFixture, type Excecao } from "./occupancy-data"

/**
 * A aula sai da sala de referência só naquela data e volta depois.
 * `de` é a sala que a aula teria no horário oficial; `para`, a que a recebe.
 */
export type TrocaPontual = {
  id: string
  /** Código da turma como se lê na tela. */
  turma: string
  disciplina: string
  data: string
  turno: Turno
  /** Faixas 1-based que trocam de sala. */
  faixas: number[]
  de: string
  para: string
  motivo: string
  desfeita: boolean
}

/** A aula muda de dia, de turno ou de faixa — em outra data, não sempre. */
export type Remanejamento = {
  id: string
  turma: string
  disciplina: string
  /** Origem: a faixa do horário oficial que fica vaga. */
  data: string
  turno: Turno
  faixa: number
  sala: string
  /** Destino. */
  dataDestino: string
  turnoDestino: Turno
  faixaDestino: number
  salaDestino: string
  motivo: string
  desfeita: boolean
}

type Estado = {
  /** Exceções do semestre: as do arquivo mais as escritas nesta sessão. */
  excecoes: Excecao[]
  trocas: TrocaPontual[]
  remanejamentos: Remanejamento[]
  /** Ids de exceção desfeitas — a exceção do fixture não some, ela é desfeita. */
  excecoesDesfeitas: string[]
  aviso: string | null
}

const inicial: Estado = {
  excecoes: excecoesFixture,
  trocas: [],
  remanejamentos: [],
  excecoesDesfeitas: [],
  aviso: null,
}

let estado: Estado = inicial
const inscritos = new Set<() => void>()

function publicar(proximo: Estado) {
  estado = proximo
  inscritos.forEach((avisa) => avisa())
}

function assinar(avisa: () => void) {
  inscritos.add(avisa)
  return () => void inscritos.delete(avisa)
}

export function useExcecoes(): Excecao[] {
  return useSyncExternalStore(assinar, () => estado, () => inicial).excecoes
}

export function useTrocas(): TrocaPontual[] {
  return useSyncExternalStore(assinar, () => estado, () => inicial).trocas
}

export function useRemanejamentos(): Remanejamento[] {
  return useSyncExternalStore(assinar, () => estado, () => inicial).remanejamentos
}

export function useExcecoesDesfeitas(): string[] {
  return useSyncExternalStore(assinar, () => estado, () => inicial).excecoesDesfeitas
}

export function useAvisoEventualidade(): string | null {
  return useSyncExternalStore(assinar, () => estado, () => inicial).aviso
}

/**
 * As exceções que valem: o que está no arquivo, o que foi escrito aqui, menos o
 * que foi desfeito. É a lista que a agenda e a ocupação consultam.
 */
export function excecoesAtuais(): Excecao[] {
  return estado.excecoes.filter((e) => !estado.excecoesDesfeitas.includes(e.id))
}

export function trocasAtuais(): TrocaPontual[] {
  return estado.trocas
}

export function remanejamentosAtuais(): Remanejamento[] {
  return estado.remanejamentos
}

export function excecaoDesfeita(id: string): boolean {
  return estado.excecoesDesfeitas.includes(id)
}

export function avisoEventualidadeAtual(): string | null {
  return estado.aviso
}

export type ResultadoEventualidade = { ok: true } | { ok: false; motivo: string }

/**
 * Faixas do turno que outra eventualidade da mesma turma já ocupa naquela data.
 * Uma ocorrência tem no máximo uma eventualidade: é isso que impede a grade de
 * mostrar duas explicações para a mesma faixa.
 */
function faixasTomadas(
  turma: string,
  data: string,
  turno: Turno,
  faixasDoTurno: number[],
): number[] {
  const tomadas = new Set<number>()
  for (const e of excecoesAtuais()) {
    if (e.turma !== turma || e.data !== data || e.turno !== turno) continue
    for (const f of e.aTurnoTodo ? faixasDoTurno : e.faixas) tomadas.add(f)
  }
  for (const t of estado.trocas) {
    if (t.desfeita || t.turma !== turma || t.data !== data || t.turno !== turno) continue
    for (const f of t.faixas) tomadas.add(f)
  }
  for (const r of estado.remanejamentos) {
    if (r.desfeita || r.turma !== turma) continue
    if (r.data === data && r.turno === turno) tomadas.add(r.faixa)
    if (r.dataDestino === data && r.turnoDestino === turno) tomadas.add(r.faixaDestino)
  }
  return [...tomadas]
}

/**
 * O que já aconteceu não se reescreve: antes de hoje a agenda é só consulta.
 * As três telas que escrevem eventualidade usam a mesma régua.
 */
function dataPassada(data: string): ResultadoEventualidade | null {
  if (data < DATA_HOJE) {
    return {
      ok: false,
      motivo: `${rotuloData(data)} é data passada: a agenda só consulta o que já aconteceu.`,
    }
  }
  return null
}

function proximoId(antes: string, existentes: { id: string }[]): string {
  const numero = existentes.length + 1
  return `${antes}-${numero}`
}

export function registrarExcecao(
  proposta: Omit<Excecao, "id">,
): ResultadoEventualidade {
  const passada = dataPassada(proposta.data)
  if (passada) return passada
  const pedidas = proposta.aTurnoTodo
    ? horariosPorTurno[proposta.turno].map((a) => a.periodo)
    : proposta.faixas
  const ocupadas = faixasTomadas(
    proposta.turma,
    proposta.data,
    proposta.turno,
    horariosPorTurno[proposta.turno].map((a) => a.periodo),
  )
  const emConflito = pedidas.filter((f) => ocupadas.includes(f))
  if (emConflito.length) {
    return {
      ok: false,
      motivo: `${rotuloFaixas(proposta.turno, emConflito)} já tem uma eventualidade nesta data. Desfaça antes de registrar outra.`,
    }
  }
  const nova: Excecao = {
    ...proposta,
    id: `excecao-${estado.excecoes.length + 1}`,
  }
  publicar({
    ...estado,
    excecoes: [...estado.excecoes, nova],
    aviso: `${proposta.tipo} registrada para a ${proposta.turma} em ${rotuloData(proposta.data)}.`,
  })
  return { ok: true }
}

export function registrarTrocaPontual(
  proposta: Omit<TrocaPontual, "id" | "desfeita">,
): ResultadoEventualidade {
  const passada = dataPassada(proposta.data)
  if (passada) return passada
  const nova: TrocaPontual = {
    ...proposta,
    id: proximoId("troca", estado.trocas),
    desfeita: false,
  }
  publicar({
    ...estado,
    trocas: [...estado.trocas, nova],
    aviso: `Aula da ${proposta.turma} na ${proposta.para} em ${rotuloData(proposta.data)}.`,
  })
  return { ok: true }
}

export function registrarRemanejamento(
  proposta: Omit<Remanejamento, "id" | "desfeita">,
): ResultadoEventualidade {
  const origem = dataPassada(proposta.data)
  if (origem) return origem
  const destino = dataPassada(proposta.dataDestino)
  if (destino) return destino
  const novo: Remanejamento = {
    ...proposta,
    id: proximoId("rem", estado.remanejamentos),
    desfeita: false,
  }
  publicar({
    ...estado,
    remanejamentos: [...estado.remanejamentos, novo],
    aviso: `Aula da ${proposta.turma} remanejada para ${rotuloData(proposta.dataDestino)}, ${proposta.faixaDestino}ª aula.`,
  })
  return { ok: true }
}

export function desfazerTroca(id: string) {
  publicar({
    ...estado,
    trocas: estado.trocas.map((t) => (t.id === id ? { ...t, desfeita: true } : t)),
    aviso: "Troca de sala desfeita.",
  })
}

export function desfazerRemanejamento(id: string) {
  publicar({
    ...estado,
    remanejamentos: estado.remanejamentos.map((r) =>
      r.id === id ? { ...r, desfeita: true } : r,
    ),
    aviso: "Remanejamento desfeito.",
  })
}

export function desfazerExcecao(id: string) {
  publicar({
    ...estado,
    excecoesDesfeitas: [...estado.excecoesDesfeitas, id],
    aviso: "Exceção desfeita. A aula volta à sala e à faixa de sempre.",
  })
}

export function resetarEventualidades() {
  publicar(inicial)
}
