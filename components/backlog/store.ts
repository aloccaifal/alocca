"use client"

import { useMemo, useSyncExternalStore } from "react"

import type { Pendencia } from "./backlog-data"
import { juntarPendencias, pendenciasDaImportacao, type PendenciaDaImportacao } from "./derive"
import type { TurmaDoVinculo } from "./server-adapter"

/**
 * Aulas do PDF que a última importação não gravou. O banco não guarda essa lista: ela vale enquanto a
 * página estiver aberta, e a próxima importação a substitui.
 */
let daImportacao: PendenciaDaImportacao[] = []
const inscritos = new Set<() => void>()
const vazio: PendenciaDaImportacao[] = []

function assinar(avisa: () => void) {
  inscritos.add(avisa)
  return () => void inscritos.delete(avisa)
}

export function registrarPendenciasDaImportacao(lista: PendenciaDaImportacao[]) {
  daImportacao = lista
  inscritos.forEach((avisa) => avisa())
}

function useImportadas() {
  return useSyncExternalStore(assinar, () => daImportacao, () => vazio)
}

/** Quantas aulas do PDF a última importação deixou de fora; somam com a contagem do servidor. */
export function useTotalDaImportacao(): number {
  return useImportadas().length
}

/** As pendências do servidor mais as aulas do PDF que a última importação não gravou. */
export function usePendencias(doServidor: Pendencia[], turmas: TurmaDoVinculo[] = []): Pendencia[] {
  const importadas = useImportadas()
  return useMemo(
    () => juntarPendencias(doServidor, pendenciasDaImportacao(importadas, turmas)),
    [doServidor, importadas, turmas],
  )
}

/** O total na tela: as do servidor mais as da importação. */
export function TotalDePendencias({ doServidor }: { doServidor: number }) {
  return doServidor + useTotalDaImportacao()
}
