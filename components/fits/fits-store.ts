"use client"

import { useSyncExternalStore } from "react"

import { registrarMudancaMapa } from "../allocation/versions-store"

import type { AulaSemSalaBase } from "./fits-data"

type Estado = {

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

export function avisoEncaixeAtual(): string | null {
  return estado.aviso
}

export function encaixarAula(aula: AulaSemSalaBase, sala: string) {
  registrarMudancaMapa({
    onde: `${aula.turma ?? aula.nome ?? aula.disciplina} · ${aula.disciplina}`,
    antes: "sem sala",
    depois: sala,
  })
  publicar({
    salasDadas: { ...estado.salasDadas, [aula.id]: sala },
    aviso: `${aula.disciplina} encaixada na ${sala}.`,
  })
}

export function soltarAula(aula: AulaSemSalaBase) {
  const { [aula.id]: removida, ...resto } = estado.salasDadas
  if (removida)
    registrarMudancaMapa({
      onde: `${aula.turma ?? aula.nome ?? aula.disciplina} · ${aula.disciplina}`,
      antes: removida,
      depois: "sem sala",
    })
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
