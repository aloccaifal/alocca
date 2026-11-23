"use client"

import { useSyncExternalStore } from "react"

import { chaveFaixa } from "./lesson-editor"
import { gradeDaTurma } from "./detail-logic"
import {
  turmas as turmasDoFixture,
  type AulaManual,
  type Turma,
  type Turno,
} from "./classes-data"
import { registrarMudancaMapa } from "../allocation/versions-store"
import { dias, horariosPorTurno, type Dia } from "./detail-data"

type Estado = {
  turmas: Turma[]

  aviso: string | null

  /** Já tentou trazer o horário do banco. Antes disso, turma que falta pode só não ter chegado. */
  carregado: boolean
}

const inicial: Estado = { turmas: turmasDoFixture, aviso: null, carregado: false }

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

export function useTurmas(): Turma[] {
  return useSyncExternalStore(assinar, pegar, pegarServidor).turmas
}

export function marcarHorarioCarregado() {
  if (!estado.carregado) publicar({ ...estado, carregado: true })
}

export function turmasAtuais(): Turma[] {
  return estado.turmas
}

function substituirTurma(turmaId: string, nova: Turma, aviso: string) {
  publicar({
    ...estado,
    turmas: estado.turmas.map((t) => (t.id === turmaId ? nova : t)),
    aviso,
  })
}

export function resetarTurmas() {
  publicar(inicial)
}

/** Id da turma que vem do horário oficial: só letras, números e hífen, para a URL não precisar codificar. */
function idDaTurma(codigo: string, turno: Turno): string {
  return slugTurma(`${codigo}-${turno}`)
}

function slugTurma(codigo: string): string {
  return codigo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function definirSala(turmaId: string, sala: string, aPartirDe: string): boolean {
  const atual = estado.turmas.find((t) => t.id === turmaId)
  if (!atual) return false

  const nova: Turma = {
    ...atual,
    sala,
    salaAnterior: atual.sala ?? undefined,
  }

  const antes = atual.sala
  registrarMudancaMapa({
    onde: `${atual.codigo} · ${atual.turno}`,
    antes: antes ?? "sem turma",
    depois: sala,
  })
  substituirTurma(
    turmaId,
    nova,
    antes
      ? `${atual.codigo} na ${sala} a partir de ${aPartirDe}. Antes disso, continua na ${antes}.`
      : `${atual.codigo} na ${sala} a partir de ${aPartirDe}.`,
  )
  return true
}

export type AulaDoHorario = {
  curso: string
  codigo: string
  turno: Turno
  dia: Dia

  faixa: number
  disciplina: string
  docente: string

  local: string
}

export type MudancaHorario = {
  tipo: "Em conflito" | "Alterada" | "Incluída" | "Removida"
  turma: string
  disc: string
  antes: string
  depois: string
}

const quandoFaixa = (aula: { dia: Dia; faixa: number; turno: Turno }) =>
  `${aula.dia.toLowerCase()} · ${aula.faixa}ª aula da ${aula.turno.toLowerCase()}`

export function aplicarHorarioOficial(aulas: AulaDoHorario[]): {
  turmas: string[]
  mudancas: MudancaHorario[]
} {
  let turmas = estado.turmas
  const mudancas: MudancaHorario[] = []
  const afetadas = new Set<string>()
  const criadas = new Set<string>()

  for (const aula of aulas) {
    let alvo = turmas.find(
      (t) => t.codigo.toLowerCase() === aula.codigo.toLowerCase() && t.turno === aula.turno,
    )
    if (!alvo) {
      alvo = {
        id: idDaTurma(aula.codigo, aula.turno),
        codigo: aula.codigo.toUpperCase(),
        ingresso: false,
        curso: aula.curso,
        turno: aula.turno,
        variacao: 0,
        gradeEditada: gradeVaga(aula.turno),
        doBanco: true,
      }
      turmas = [...turmas, alvo]
      criadas.add(alvo.id)
    }

    const turma = alvo
    const antes = gradeDaTurma(turma).find((c) => c.dia === aula.dia && c.periodo === aula.faixa)
    const escrita: AulaManual = {
      disciplina: aula.disciplina,
      docente: aula.docente,
      alunos: null,
      local: aula.local || "referencia",
    }
    turmas = turmas.map((t) =>
      t.id === turma.id
        ? {
            ...t,
            gradeEditada: { ...(t.gradeEditada ?? {}), [chaveFaixa(aula.dia, aula.faixa)]: escrita },
          }
        : t,
    )
    afetadas.add(turma.id)

    if (criadas.has(turma.id) || !antes || antes.tipo === "vaga") {
      mudancas.push({
        tipo: "Incluída",
        turma: turma.codigo,
        disc: aula.disciplina,
        antes: "não existia",
        depois: quandoFaixa(aula),
      })
    } else if (antes.disciplina !== aula.disciplina || (antes.docente ?? "") !== aula.docente) {
      mudancas.push({
        tipo: "Alterada",
        turma: turma.codigo,
        disc: aula.disciplina,
        antes: antes.docente ? `${antes.disciplina} · ${antes.docente}` : antes.disciplina,
        depois: aula.docente ? `${aula.disciplina} · ${aula.docente}` : aula.disciplina,
      })
    }

    if (!aula.local && turma.sala) {
      const outra = turmas.find(
        (t) =>
          t.id !== turma.id &&
          t.turno === aula.turno &&
          t.sala === turma.sala &&
          gradeDaTurma(t).some((c) => c.dia === aula.dia && c.periodo === aula.faixa && c.tipo !== "vaga"),
      )
      if (outra) {
        mudancas.push({
          tipo: "Em conflito",
          turma: turma.codigo,
          disc: aula.disciplina,
          antes: `${outra.codigo} já ocupa ${quandoFaixa(aula)}`,
          depois: quandoFaixa(aula),
        })
      }
    }
  }

  publicar({
    ...estado,
    turmas,
    aviso:
      `${aulas.length} ${aulas.length === 1 ? "aula gravada" : "aulas gravadas"} do horário oficial` +
      (afetadas.size ? ` em ${afetadas.size} ${afetadas.size === 1 ? "turma" : "turmas"}.` : "."),
  })

  return { turmas: [...afetadas], mudancas }
}

/**
 * Coloca no store a grade que está no banco. Diferente de `aplicarHorarioOficial`: aqui o banco é a
 * fonte daquela turma, então a grade é substituída — misturar com o que o fixture traz mostraria aula
 * que o PDF não tem. Não registra mudança: nada mudou, a tela só acordou com o que já estava gravado.
 */
/**
 * A grade toda vaga do turno: na turma do horário oficial, a faixa sem aula é vaga. Sem isto, a faixa
 * que o banco não trouxe mostraria a aula do modelo do protótipo (`gradeDaTurma` preenche o vazio).
 */
function gradeVaga(turno: Turno): Record<string, AulaManual | null> {
  return Object.fromEntries(
    dias.flatMap((dia) => horariosPorTurno[turno].map((h) => [chaveFaixa(dia, h.periodo), null] as const)),
  )
}

export function restaurarHorarioDoBanco(
  aulas: AulaDoHorario[],
): { turmas: number; aulas: number } {
  const porTurma = new Map<string, AulaDoHorario[]>()
  for (const aula of aulas) {
    const chave = `${aula.codigo.toLowerCase()}|${aula.turno}`
    porTurma.set(chave, [...(porTurma.get(chave) ?? []), aula])
  }

  let turmas = estado.turmas
  let gravadas = 0
  for (const [chave, lista] of porTurma) {
    const grade: Record<string, AulaManual | null> = gradeVaga(lista[0].turno)
    for (const aula of lista) {
      grade[chaveFaixa(aula.dia, aula.faixa)] = {
        disciplina: aula.disciplina,
        docente: aula.docente,
        alunos: null,
        local: aula.local || "referencia",
      }
    }
    const alvo = turmas.find((t) => `${t.codigo.toLowerCase()}|${t.turno}` === chave)
    if (alvo) {
      turmas = turmas.map((t) => (t.id === alvo.id ? { ...t, gradeEditada: grade, doBanco: true } : t))
    } else {
      turmas = [
        ...turmas,
        {
          id: idDaTurma(lista[0].codigo, lista[0].turno),
          codigo: lista[0].codigo.toUpperCase(),
          ingresso: false,
          curso: lista[0].curso,
          turno: lista[0].turno,
          variacao: 0,
          gradeEditada: grade,
          doBanco: true,
        },
      ]
    }
    gravadas += lista.length
  }
  // A turma do banco que não veio nesta leitura teve as aulas encerradas: a grade dela esvazia,
  // e o cadastro (id, código, curso, turno) fica.
  turmas = turmas.map((t) =>
    t.doBanco && !porTurma.has(`${t.codigo.toLowerCase()}|${t.turno}`) ? { ...t, gradeEditada: gradeVaga(t.turno) } : t,
  )
  publicar({ ...estado, turmas })
  return { turmas: porTurma.size, aulas: gravadas }
}
