/**
 * As aulas do PDF que a última importação não gravou, como pendências de "Conflito com a nova
 * versão do horário". As outras pendências vêm calculadas do servidor (server-adapter.ts).
 */
import type { horario } from "@aloca/contracts"

import { codigoDaTurma } from "../classes/logic"
import { hrefDaTurma } from "@/lib/turmas/url"
import type { Pendencia, TipoPendenciaId, Turno } from "./backlog-data"
import type { TurmaDoVinculo } from "./server-adapter"

export type PendenciaDaImportacao = horario.PendenciaDaImportacao

const ordinais = (faixas: number[]) => faixas.map((f) => `${f}ª`).join(" e ")

export const motivoDaPendencia: Record<PendenciaDaImportacao["motivo"], string> = {
  aula_manual: "a turma tem aula feita à mão nesse horário ou nessa disciplina",
  choque_no_pdf: "o PDF põe outra aula da turma nessa faixa",
}

/** Sem caixa e sem acento: "211c manha" e "211C Manhã" são a mesma turma. */
const chave = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()

const turnoDoNome = (nome: string): Turno => {
  const turno = /(manha|tarde|noite)$/.exec(chave(nome))?.[1]
  return turno === "tarde" ? "Tarde" : turno === "noite" ? "Noite" : "Manhã"
}

export function pendenciasDaImportacao(lista: PendenciaDaImportacao[], turmas: TurmaDoVinculo[]): Pendencia[] {
  return lista.map((p, i) => {
    const turma = turmas.find((t) => chave(t.nome) === chave(p.turma))
    const nome = turma?.nome ?? p.turma
    return {
      id: `conflito-horario-${i}-${p.aulaManualId}`,
      tipo: "conflito-horario",
      turma: codigoDaTurma(nome),
      curso: null,
      turno: turnoDoNome(nome),
      href: turma ? hrefDaTurma(turma) : undefined,
      detalhe: `${p.disciplina}, ${p.dia.toLowerCase()}-feira, ${ordinais(p.faixas)} aula: não entrou, ${motivoDaPendencia[p.motivo]}`,
    }
  })
}

const ordemDosTipos: TipoPendenciaId[] = ["turma-sem-sala", "acima-capacidade", "aula-sem-sala", "laboratorio-sem-sala", "conflito-horario", "eventualidade-sem-ocorrencia", "sem-estimativa"]

/** As do servidor e as da importação juntas, agrupadas por tipo na ordem do protótipo. */
export function juntarPendencias(doServidor: Pendencia[], daImportacao: Pendencia[]): Pendencia[] {
  const todas = [...doServidor, ...daImportacao]
  return ordemDosTipos.flatMap((tipo) => todas.filter((p) => p.tipo === tipo))
}
