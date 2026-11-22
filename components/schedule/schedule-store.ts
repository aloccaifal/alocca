"use client"

import { useSyncExternalStore } from "react"

import { DATA_HOJE } from "../calendar/calendar-data"
import { rotuloData } from "../calendar/calendar-logic"
import type { MudancaHorario } from "../classes/store"

import { importacoesHorario, versaoHorarioDivulgada, type ImporteHorario, type VersaoHorario } from "./schedule-data"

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

export function ultimaVersao(): VersaoHorario {
  return estado.versoes[0]
}

export function registrarImportacaoHorario({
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
  const versao = versaoDoBanco ?? (estado.importes[0]?.versao ?? 0) + 1
  const em = rotuloData(DATA_HOJE)
  publicar({
    importes: [{ arquivo, paginas, em, por, versao }, ...estado.importes],
    versoes: [
      {
        versao,
        em,
        por,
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

/**
 * Troca o histórico de importações pelo que está no banco. Substitui, não acrescenta: enquanto o
 * histórico veio do fixture, a tela podia anunciar "versão 1 = tal PDF" de um PDF que nunca foi
 * importado, ao lado de turmas que vieram de outro lugar. Uma tela que contradiz o próprio dado é
 * pior que uma tela vazia.
 */
export function registrarHistoricoDoBanco(
  versoes: { numero: number; arquivo: string; em: string; por: string }[],
) {
  if (!versoes.length) return
  publicar({
    importes: versoes.map((v) => ({
      arquivo: v.arquivo,
      // O banco não guarda o total de páginas (não há coluna para isso): fica null, e a tela mostra "—".
      paginas: null,
      em: v.em,
      por: v.por,
      versao: v.numero,
    })),
    versoes: versoes.map((v) => ({ versao: v.numero, em: v.em, por: v.por, mudancas: [] })),
    aviso: null,
  })
}

/**
 * Registra no histórico a importação que já está no banco. A tela abre mostrando "versão N" em vez de
 * fingir que nada foi importado nunca; sem mudanças porque o diff se mede contra a versão anterior,
 * que não está na memória desta sessão.
 */
export function registrarImportacaoDoBanco(importe: {
  arquivo: string
  paginas: number | null
  em: string
  por: string
  versao: number
}) {
  if (estado.importes.some((i) => i.versao === importe.versao)) return
  publicar({
    importes: [importe, ...estado.importes],
    versoes: estado.versoes.some((v) => v.versao === importe.versao)
      ? estado.versoes
      : [...estado.versoes, { versao: importe.versao, em: importe.em, por: importe.por, mudancas: [] }],
    aviso: null,
  })
}
