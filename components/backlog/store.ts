"use client"

import { useMemo, useSyncExternalStore } from "react"

import { useTurmas } from "../classes/store"
import type { Pendencia } from "./backlog-data"
import { pendenciasDasTurmas, type PendenciaDaImportacao } from "./derive"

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

export function usePendencias(): Pendencia[] {
  const turmas = useTurmas()
  const importadas = useSyncExternalStore(assinar, () => daImportacao, () => vazio)
  return useMemo(() => pendenciasDasTurmas(turmas, importadas), [turmas, importadas])
}

export function TotalDePendencias() {
  return usePendencias().length
}
