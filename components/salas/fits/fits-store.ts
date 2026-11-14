"use client"

import { useSyncExternalStore } from "react"

import type { AulaSemSalaBase } from "./fits-data"

/**
 * Estado dos encaixes da aba aberta. Só guarda o que a pessoa decidiu — aula por
 * sala. A lista de aulas que esperam uma sala vem da lógica (`fits-logic`), que
 * lê o horário e o que foi escrito nas turmas, então não há duas fontes do
 * mesmo fato. Recarregar a página volta ao começo: não existe backend.
 */

type Estado = {
  /** id da aula → sala que ela recebeu. */
  salasDadas: Record<string, string>
  aviso: string | null
}

const inicial: Estado = { salasDadas: {}, aviso: null }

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

/** Na servidor o estado é sempre o inicial — é o que sai no HTML prerenderizado. */
function pegarServidor() {
  return inicial
}

export function useSalasDadas(): Record<string, string> {
  return useSyncExternalStore(assinar, pegar, pegarServidor).salasDadas
}

export function useAvisoEncaixe(): string | null {
  return useSyncExternalStore(assinar, pegar, pegarServidor).aviso
}

export function salasDadasAtuais(): Record<string, string> {
  return estado.salasDadas
}

/** O recado atual, fora do React — para quem precisa ler sem estar numa tela. */
export function avisoEncaixeAtual(): string | null {
  return estado.aviso
}

/** Dar sala a uma aula: a sala fica só nas faixas dela, o resto da grade não muda. */
export function encaixarAula(aula: AulaSemSalaBase, sala: string) {
  publicar({
    salasDadas: { ...estado.salasDadas, [aula.id]: sala },
    aviso: `${aula.disciplina} encaixada na ${sala}.`,
  })
}

/** Tirar a sala devolve a aula para as pendências. */
export function soltarAula(aula: AulaSemSalaBase) {
  const { [aula.id]: removida, ...resto } = estado.salasDadas
  publicar({
    salasDadas: resto,
    aviso: removida
      ? "Encaixe removido. A aula voltou para as pendências."
      : "Nada para remover.",
  })
}

export function resetarEncaixes() {
  publicar(inicial)
}
