// Funções puras: o servidor monta a lista com elas e a tela recebe o resultado pronto.
import type { alocacao } from "@aloca/contracts"

import { codigoDaTurma } from "@/components/classes/logic"
import { hrefDaTurma } from "@/lib/turmas/url"

import type { Pendencia, TipoPendenciaId, Turno } from "./backlog-data"

/** A turma como a tela a conhece para ligar uma pendência à página dela. */
export type TurmaDoVinculo = { id: number; nome: string }

/**
 * O que a tela de pendências (e a home) recebe do servidor. Com `erroDeLeitura`, as listas
 * vêm vazias e a tela mostra só o motivo.
 */
export type PendenciasDaTela = {
  pendencias: Pendencia[]
  /** Para ligar as aulas do PDF que a importação não gravou à turma delas. */
  turmas: TurmaDoVinculo[]
  erroDeLeitura?: string
}

const tipoDaTela: Record<alocacao.TipoDePendencia, TipoPendenciaId> = {
  turma_sem_sala: "turma-sem-sala",
  acima_da_capacidade: "acima-capacidade",
  aula_sem_sala: "aula-sem-sala",
  laboratorio_sem_sala: "laboratorio-sem-sala",
  conflito_nova_versao: "conflito-horario",
  sem_estimativa: "sem-estimativa",
  eventualidade_sem_ocorrencia: "eventualidade-sem-ocorrencia",
}

export function pendenciaDaTela(p: alocacao.Pendencia): Pendencia {
  return {
    // A eventualidade entra no id: duas da mesma turma são duas linhas, e o id é a chave da linha.
    id: `${p.tipo}-${p.turma.id}-${p.aulaId ?? 0}${p.eventualidade ? `-${p.eventualidade.id}` : ""}`,
    tipo: tipoDaTela[p.tipo],
    turma: codigoDaTurma(p.turma.nome),
    detalhe: p.detalhe,
    curso: p.curso.nome,
    // O turno vem pelo nome cadastrado no banco: Manhã, Tarde ou Noite.
    turno: p.turno as Turno,
    // A eventualidade se resolve na agenda; as outras, na página da turma.
    href: p.tipo === "eventualidade_sem_ocorrencia" ? "/salas/agenda" : hrefDaTurma(p.turma),
  }
}
