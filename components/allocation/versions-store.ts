"use client"

import { useSyncExternalStore } from "react"

export type MudancaMapa = {
  onde: string
  antes: string
  depois: string
}

export type VersaoMapa = {
  versao: number
  data: string
  por: string
  observacao?: string
  mudancas: MudancaMapa[]
}

const RESPONSAVEL = "Marina Costa"

const versoesFixture: VersaoMapa[] = [
  {
    versao: 3,
    data: "2026-03-02",
    por: "Marina Costa",
    mudancas: [
      { onde: "BPRI-1-07 · manhã", antes: "411C", depois: "sem turma" },
      { onde: "BPRI-2-11 · manhã", antes: "sem turma", depois: "411C" },
      { onde: "BINF-1-05 · tarde", antes: "sem turma", depois: "922C" },
      { onde: "BPRI-2-05 · noite", antes: "sem turma", depois: "8º P de Letras" },
    ],
  },
  {
    versao: 2,
    data: "2026-02-20",
    por: "Marina Costa",
    mudancas: [
      { onde: "BPRI-1-24 · manhã", antes: "sem turma", depois: "912C" },
      { onde: "BQUI-1-13 · tarde", antes: "722C", depois: "721C" },
    ],
  },
  { versao: 1, data: "2026-02-05", por: "Paulo Henrique Lima", mudancas: [] },
]

type Estado = {
  divulgada: number
  pendentes: MudancaMapa[]
  versoes: VersaoMapa[]
  aviso: string | null
}

const inicial: Estado = {
  divulgada: versoesFixture[0].versao,
  pendentes: versoesFixture[0].mudancas,
  versoes: versoesFixture,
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

export function useVersaoDivulgada(): number {
  return useSyncExternalStore(assinar, () => pegar().divulgada, () => pegarServidor().divulgada)
}

export function useMudancasPendentes(): MudancaMapa[] {
  return useSyncExternalStore(assinar, () => pegar().pendentes, () => pegarServidor().pendentes)
}

export function useVersoesMapa(): VersaoMapa[] {
  return useSyncExternalStore(assinar, () => pegar().versoes, () => pegarServidor().versoes)
}

export function useAvisoVersao(): string | null {
  return useSyncExternalStore(assinar, () => pegar().aviso, () => pegarServidor().aviso)
}

export function versaoDivulgadaAtual(): number {
  return estado.divulgada
}

export function mudancasPendentes(): MudancaMapa[] {
  return estado.pendentes
}

export function versoesMapaAtuais(): VersaoMapa[] {
  return estado.versoes
}

export function avisoVersaoAtual(): string | null {
  return estado.aviso
}

export function responsavelAtual(): string {
  return RESPONSAVEL
}

export function proximaVersao(): number {
  return estado.divulgada + 1
}

export function dataEmDia(iso: string): string {
  const [ano, mes, dia] = iso.split("-")
  return `${dia}/${mes}/${ano}`
}

export function registrarMudancaMapa(mudanca: MudancaMapa) {
  publicar({ ...estado, pendentes: [...estado.pendentes, mudanca] })
}

export function marcarVersaoDivulgada(observacao = ""): number {
  const versao = estado.divulgada + 1
  const nova: VersaoMapa = {
    versao,
    data: new Date().toISOString().slice(0, 10),
    por: RESPONSAVEL,
    ...(observacao.trim() ? { observacao: observacao.trim() } : {}),
    mudancas: estado.pendentes,
  }

  publicar({
    divulgada: versao,
    pendentes: [],
    versoes: [nova, ...estado.versoes],
    aviso: `Versão ${versao} registrada como divulgada.`,
  })
  return versao
}

export function limparAvisoVersao() {
  if (estado.aviso !== null) publicar({ ...estado, aviso: null })
}

export function resetarVersoesMapa() {
  publicar(inicial)
}
