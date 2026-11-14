"use client"

import { useSyncExternalStore } from "react"

import { DATA_HOJE } from "../calendar/calendar-data"
import { rotuloData } from "../calendar/calendar-logic"
import type { MudancaHorario } from "../classes/store"

import { importacoesHorario, versaoHorarioDivulgada, type ImporteHorario, type VersaoHorario } from "./schedule-data"

/**
 * As importações do horário oficial na sessão. Cada importação grava uma versão
 * com o que ela mudou — é a lista que a tela "Nova versão do horário" mostra antes
 * de alguém confiar na grade nova.
 */

type Estado = {
  importes: ImporteHorario[]
  versoes: VersaoHorario[]
  aviso: string | null
}

const inicial: Estado = {
  importes: importacoesHorario,
  versoes: [versaoHorarioDivulgada],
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

export function useImportesHorario(): ImporteHorario[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).importes
}
export function useVersoesHorario(): VersaoHorario[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).versoes
}
export function useAvisoHorario(): string | null {
  return useSyncExternalStore(assinar, pegar, pegarServidor).aviso
}

/** A versão mais recente — é dela que a tela de mudanças fala. */
export function ultimaVersao(): VersaoHorario {
  return estado.versoes[0]
}

export function registrarImportacaoHorario({
  arquivo,
  cursoTurno,
  por,
  mudancas,
}: {
  arquivo: string
  cursoTurno: string
  por: string
  mudancas: MudancaHorario[]
}): number {
  const versao = (estado.importes[0]?.versao ?? 0) + 1
  const em = rotuloData(DATA_HOJE)
  publicar({
    importes: [{ arquivo, cursoTurno, em, por, versao }, ...estado.importes],
    versoes: [
      {
        versao,
        em,
        por,
        incluidas: mudancas.filter((m) => m.tipo === "Incluída").length,
        alteradas: mudancas.filter((m) => m.tipo === "Alterada").length,
        removidas: mudancas.filter((m) => m.tipo === "Removida").length,
        mudancas,
      },
      ...estado.versoes,
    ],
    aviso: `Versão ${versao} do horário registrada.`,
  })
  return versao
}

export function resetarHorarioOficial() {
  publicar(inicial)
}
