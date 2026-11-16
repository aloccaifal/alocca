"use client"

import { useSyncExternalStore } from "react"

import {
  destinacoes as destinacoesFixture,
  usosFixos as usosFixosFixture,
} from "../allocation/rooms-data"
import type { Turma, Turno } from "../classes/classes-data"

export type UsoFixo = { sala: string; turno: Turno; atividade: string }

export type Destinacao = { sala: string; turno: Turno; curso: string }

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

export function usosFixosAtuais(): UsoFixo[] {
  return estado.usos
}

export function destinacoesAtuais(): Destinacao[] {
  return estado.destinacoes
}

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

export type LinhaUsoImportada = {
  tipo: "uso" | "destinacao"
  sala: string
  turno: Turno
  atividade: string
  curso: string
}

export function importarUsos(linhas: LinhaUsoImportada[]): number {
  let usos = estado.usos
  let destinacoes = estado.destinacoes

  for (const linha of linhas) {
    const k = chave(linha.sala, linha.turno)
    usos = usos.filter((u) => chave(u.sala, u.turno) !== k)
    destinacoes = destinacoes.filter((d) => chave(d.sala, d.turno) !== k)
    if (linha.tipo === "uso") {
      usos = [
        ...usos,
        { sala: linha.sala, turno: linha.turno, atividade: linha.atividade },
      ]
    } else {
      destinacoes = [
        ...destinacoes,
        { sala: linha.sala, turno: linha.turno, curso: linha.curso },
      ]
    }
  }

  publicar({
    usos,
    destinacoes,
    aviso: "Usos fixos e destinações atualizados pela planilha.",
  })
  return linhas.length
}

export function resetarUsos() {
  publicar(inicial)
}
