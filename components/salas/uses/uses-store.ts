"use client"

import { useSyncExternalStore } from "react"

import {
  destinacoes as destinacoesFixture,
  usosFixos as usosFixosFixture,
} from "../allocation/rooms-data"
import type { Turma, Turno } from "../classes/classes-data"

/** Atividade não letiva que dá uso à sala no turno inteiro. */
export type UsoFixo = { sala: string; turno: Turno; atividade: string }

/** Sala guardada para um curso num turno, sem turma definida. */
export type Destinacao = { sala: string; turno: Turno; curso: string }

/** Uma sala e um turno só têm um uso fixo e uma destinação. */
const chave = (sala: string, turno: Turno) => `${sala}|${turno}`

type Estado = {
  usos: UsoFixo[]
  destinacoes: Destinacao[]
  aviso: string | null
}

const inicial: Estado = {
  usos: usosFixosFixture as UsoFixo[],
  destinacoes: destinacoesFixture as Destinacao[],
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

function pegar() {
  return estado
}

/** Na servidor o estado é sempre o fixture — é o que sai no HTML prerenderizado. */
function pegarServidor() {
  return inicial
}

export function useUsosFixos(): UsoFixo[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).usos
}

export function useDestinacoes(): Destinacao[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).destinacoes
}

export function useAvisoUso(): string | null {
  return useSyncExternalStore(assinar, pegar, pegarServidor).aviso
}

/** Para a lógica pura, que decide sala livre, ler o que a sessão escreveu. */
export function usosFixosAtuais(): UsoFixo[] {
  return estado.usos
}

export function destinacoesAtuais(): Destinacao[] {
  return estado.destinacoes
}

/** O recado atual, fora do React — para quem precisa ler sem estar numa tela. */
export function avisoUsoAtual(): string | null {
  return estado.aviso
}

export function usoFixoDaSala(sala: string, turno: Turno): UsoFixo | undefined {
  return estado.usos.find((u) => u.sala === sala && u.turno === turno)
}

export function destinacaoDaSala(sala: string, turno: Turno): Destinacao | undefined {
  return estado.destinacoes.find((d) => d.sala === sala && d.turno === turno)
}

export type ResultadoUso = { ok: true } | { ok: false; motivo: string }

/**
 * A sala que é referência de uma turma no turno não pode virar uso fixo nem
 * destinação: a turma perderia a sala sem que ninguém tivesse trocado a
 * alocação dela. Quem quiser o uso fixo troca a sala da turma antes.
 */
function salaTomadaPorTurma(
  sala: string,
  turno: Turno,
  turmas: Turma[],
): Turma | undefined {
  return turmas.find((t) => t.sala === sala && t.turno === turno)
}

export function registrarUsoFixo(
  { sala, turno, atividade }: { sala: string; turno: Turno; atividade: string },
  turmas: Turma[],
): ResultadoUso {
  const ocupada = salaTomadaPorTurma(sala, turno, turmas)
  if (ocupada) {
    return {
      ok: false,
      motivo: `A ${sala} é sala de referência da ${ocupada.codigo} nesse turno. Troque a sala de referência da turma antes.`,
    }
  }
  const nova = { sala, turno, atividade }
  publicar({
    ...estado,
    usos: [
      ...estado.usos.filter((u) => chave(u.sala, u.turno) !== chave(sala, turno)),
      nova,
    ],
    aviso: `Uso fixo registrado para a ${sala}.`,
  })
  return { ok: true }
}

export function registrarDestinacao(
  { sala, turno, curso }: { sala: string; turno: Turno; curso: string },
  turmas: Turma[],
): ResultadoUso {
  const ocupada = salaTomadaPorTurma(sala, turno, turmas)
  if (ocupada) {
    return {
      ok: false,
      motivo: `A ${sala} é sala de referência da ${ocupada.codigo} nesse turno. Troque a sala de referência da turma antes.`,
    }
  }
  publicar({
    ...estado,
    destinacoes: [
      ...estado.destinacoes.filter((d) => chave(d.sala, d.turno) !== chave(sala, turno)),
      { sala, turno, curso },
    ],
    aviso: `Destinação registrada para a ${sala}.`,
  })
  return { ok: true }
}

export function removerUsoFixo(sala: string, turno: Turno) {
  publicar({
    ...estado,
    usos: estado.usos.filter((u) => chave(u.sala, u.turno) !== chave(sala, turno)),
    aviso: `Uso fixo da ${sala} removido.`,
  })
}

export function removerDestinacao(sala: string, turno: Turno) {
  publicar({
    ...estado,
    destinacoes: estado.destinacoes.filter(
      (d) => chave(d.sala, d.turno) !== chave(sala, turno),
    ),
    aviso: `Destinação da ${sala} removida.`,
  })
}

/** Devolve ao fixture. O estado é da aba aberta, então recarregar já faria isso. */
export function resetarUsos() {
  publicar(inicial)
}
