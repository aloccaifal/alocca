"use client"

import { useSyncExternalStore } from "react"

import { turmas as turmasDoFixture, type Turma } from "./turmas-data"

/**
 * Estado de turmas da aba aberta. O fixture é o ponto de partida; o que a pessoa
 * faz nesta sessão — dar sala a uma turma, trocar a sala — vive aqui e aparece
 * em toda tela que ler a loja. Recarregar a página volta ao fixture: não existe
 * backend, e fingir persistência seria pior que dizer o que é.
 */

type Estado = {
  turmas: Turma[]
  /** Recado da última ação, mostrado uma vez na tela que recebe a pessoa. */
  aviso: string | null
}

const inicial: Estado = { turmas: turmasDoFixture, aviso: null }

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

export function useTurmas(): Turma[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).turmas
}

export function useAviso(): string | null {
  return useSyncExternalStore(assinar, pegar, pegarServidor).aviso
}

export function turmaPorId(id: string): Turma | undefined {
  return estado.turmas.find((t) => t.id === id)
}

/**
 * Devolve ao fixture e limpa o recado. Existe porque o estado é da aba aberta:
 * sem isto, uma troca feita num teste mudaria o teste seguinte.
 */
export function resetarTurmas() {
  publicar(inicial)
}

export function limparAviso() {
  if (estado.aviso !== null) publicar({ ...estado, aviso: null })
}

/**
 * Dá (ou troca) a sala de referência da turma e diz o que aconteceu. Cadeiras
 * não se guardam aqui: vêm do cadastro da sala nova.
 */
export function definirSala(turmaId: string, sala: string, aPartirDe: string): boolean {
  const atual = estado.turmas.find((t) => t.id === turmaId)
  if (!atual) return false

  const nova: Turma = {
    ...atual,
    sala,
    salaAnterior: atual.sala ?? undefined,
  }

  const antes = atual.sala
  publicar({
    turmas: estado.turmas.map((t) => (t.id === turmaId ? nova : t)),
    aviso: antes
      ? `${atual.codigo} na ${sala} a partir de ${aPartirDe}. Antes disso, continua na ${antes}.`
      : `${atual.codigo} na ${sala} a partir de ${aPartirDe}.`,
  })
  return true
}
