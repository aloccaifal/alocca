"use client"

import { useSyncExternalStore } from "react"

import {
  chaveFaixa,
  conferirAula,
  type PropostaAula,
} from "./aula-editor"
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

/** O recado atual, fora do React — para quem precisa ler sem estar numa tela. */
export function avisoAtual(): string | null {
  return estado.aviso
}

function substituirTurma(turmaId: string, nova: Turma, aviso: string) {
  publicar({
    turmas: estado.turmas.map((t) => (t.id === turmaId ? nova : t)),
    aviso,
  })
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
  substituirTurma(
    turmaId,
    nova,
    antes
      ? `${atual.codigo} na ${sala} a partir de ${aPartirDe}. Antes disso, continua na ${antes}.`
      : `${atual.codigo} na ${sala} a partir de ${aPartirDe}.`,
  )
  return true
}

/** "quinta-feira, 6ª aula da noite" — como a própria tela escreve um horário. */
function quandoAula(proposta: PropostaAula): string {
  const faixas = proposta.faixas.map((f) => `${f}ª`).join(" e ")
  return `${proposta.dia.toLowerCase()}-feira, ${faixas} aula da ${proposta.turno.toLowerCase()}`
}

/**
 * Escreve a aula na grade da turma. A conferência decide onde ela para: na
 * grade do turno, ou na lista de aulas sem sala quando é de contraturno ou a
 * sala já estava tomada naquela faixa. Recusa sem escrever quando a turma já
 * ocupa aquele horário.
 */
export function salvarAula(turmaId: string, proposta: PropostaAula): boolean {
  const atual = estado.turmas.find((t) => t.id === turmaId)
  if (!atual) return false

  const { bloqueio, destino } = conferirAula({
    turma: atual,
    turmas: estado.turmas,
    proposta,
  })
  if (bloqueio) return false

  const quando = quandoAula(proposta)
  const aula = {
    disciplina: proposta.disciplina.trim(),
    docente: proposta.docente.trim(),
    alunos: proposta.alunos,
    local: proposta.local,
  }

  if (destino === "sem-sala") {
    substituirTurma(
      turmaId,
      {
        ...atual,
        aulasSemSala: [
          ...(atual.aulasSemSala ?? []),
          {
            id: `aula-${turmaId}-${(atual.aulasSemSala?.length ?? 0) + 1}`,
            disciplina: aula.disciplina,
            quando,
            motivo:
              proposta.turno !== atual.turno
                ? "Contraturno"
                : "Sala ocupada na inclusão manual",
          },
        ],
      },
      `${aula.disciplina} entrou como aula sem sala (${quando}). Ela está em Aulas sem sala e em pendências.`,
    )
    return true
  }

  substituirTurma(
    turmaId,
    {
      ...atual,
      gradeEditada: {
        ...(atual.gradeEditada ?? {}),
        ...Object.fromEntries(
          proposta.faixas.map((faixa) => [chaveFaixa(proposta.dia, faixa), aula]),
        ),
      },
    },
    proposta.substituindo
      ? `${aula.disciplina} alterada — ${quando}.`
      : `${aula.disciplina} incluída na grade da ${atual.codigo} (${quando}).`,
  )
  return true
}

/** Tira a aula da faixa: o horário não some, fica como aula vaga. */
export function excluirAula(turmaId: string, chave: string): boolean {
  const atual = estado.turmas.find((t) => t.id === turmaId)
  if (!atual) return false

  substituirTurma(
    turmaId,
    { ...atual, gradeEditada: { ...(atual.gradeEditada ?? {}), [chave]: null } },
    "Aula excluída. A faixa de horário ficou como aula vaga.",
  )
  return true
}
