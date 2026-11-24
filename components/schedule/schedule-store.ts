"use client"

import { useSyncExternalStore } from "react"

import { hojeNoCampus } from "../calendar/calendar-data"
import { rotuloData } from "../calendar/calendar-logic"
import type { MudancaHorario } from "../classes/store"

import { importacoesHorario, versaoHorarioDivulgada, type ImporteHorario, type VersaoHorario } from "./schedule-data"

type Status = {
  importRecords: ImporteHorario[]
  versions: VersaoHorario[]
  notice: string | null
}

const initial: Status = {
  importRecords: importacoesHorario,
  versions: [versaoHorarioDivulgada],
  notice: null,
}

let status: Status = initial
const enrolled = new Set<() => void>()

function publish(next: Status) {
  status = next
  enrolled.forEach((warn) => warn())
}

function subscribe(warn: () => void) {
  enrolled.add(warn)
  return () => void enrolled.delete(warn)
}

function get() {
  return status
}

function getServer() {
  return initial
}

export function useScheduleImports(): ImporteHorario[] {
  return useSyncExternalStore(subscribe, get, getServer).importRecords
}
export function useScheduleVersions(): VersaoHorario[] {
  return useSyncExternalStore(subscribe, get, getServer).versions
}
export function useScheduleNotice(): string | null {
  return useSyncExternalStore(subscribe, get, getServer).notice
}

export function latestVersion(): VersaoHorario {
  return status.versions[0]
}

export function recordScheduleImport({
  arquivo,
  paginas,
  por,
  mudancas,
  versao: versaoDoBanco,
}: {
  arquivo: string
  paginas: number | null
  por: string
  mudancas: MudancaHorario[]
  /** Número que o banco deu à versão. Ele manda: duas numerações diferentes na mesma tela é mentira. */
  versao?: number
}): number {
  const version = versaoDoBanco ?? (status.importRecords[0]?.versao ?? 0) + 1
  const em = rotuloData(hojeNoCampus())
  publish({
    importRecords: [{ arquivo, paginas, em, por, versao: version }, ...status.importRecords],
    versions: [
      {
        versao: version,
        em,
        por,
        mudancas,
      },
      ...status.versions,
    ],
    notice: `Versão ${version} do horário registrada.`,
  })
  return version
}

export function resetOfficialSchedule() {
  publish(initial)
}

/**
 * Troca o histórico de importações pelo que está no banco. Substitui, não acrescenta: enquanto o
 * histórico veio do fixture, a tela podia anunciar "versão 1 = tal PDF" de um PDF que nunca foi
 * importado, ao lado de turmas que vieram de outro lugar. Uma tela que contradiz o próprio dado é
 * pior que uma tela vazia.
 */
export function recordDatabaseHistory(
  versions: { versionNumber: number; arquivo: string; em: string; por: string }[],
) {
  if (!versions.length) return
  publish({
    importRecords: versions.map((v) => ({
      arquivo: v.arquivo,
      // O banco não guarda o total de páginas (não há coluna para isso): fica null, e a tela mostra "—".
      paginas: null,
      em: v.em,
      por: v.por,
      versao: v.versionNumber,
    })),
    versions: versions.map((v) => ({ versao: v.versionNumber, em: v.em, por: v.por, mudancas: [] })),
    notice: null,
  })
}

/**
 * Registra no histórico a importação que já está no banco. A tela abre mostrando "versão N" em vez de
 * fingir que nada foi importado nunca; sem mudanças porque o diff se mede contra a versão anterior,
 * que não está na memória desta sessão.
 */
export function recordDatabaseImport(importRecord: {
  arquivo: string
  paginas: number | null
  em: string
  por: string
  versao: number
}) {
  if (status.importRecords.some((i) => i.versao === importRecord.versao)) return
  publish({
    importRecords: [importRecord, ...status.importRecords],
    versions: status.versions.some((v) => v.versao === importRecord.versao)
      ? status.versions
      : [...status.versions, { versao: importRecord.versao, em: importRecord.em, por: importRecord.por, mudancas: [] }],
    notice: null,
  })
}
