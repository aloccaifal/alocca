/**
 * Pendências calculadas das turmas que estão na tela, e não de uma lista fixa: alocar a sala, informar a
 * estimativa ou importar o horário muda a lista na hora.
 */
import type { horario } from "@aloca/contracts"

import { cadeirasDaTurma, type Turma } from "../classes/classes-data"
import { pendencias as pendenciasDoFixture, type Pendencia, type Turno } from "./backlog-data"

export type PendenciaDaImportacao = horario.PendenciaDaImportacao

const hrefDaTurma = (turma: Turma) => `/alocacao/turmas/${turma.id}`

const ordinais = (faixas: number[]) => faixas.map((f) => `${f}ª`).join(" e ")

function daTurma(turma: Turma): Pendencia[] {
  const base = { turma: turma.codigo, curso: turma.curso, turno: turma.turno, href: hrefDaTurma(turma) }
  const lista: Pendencia[] = []
  if (!turma.sala) {
    lista.push({ ...base, id: `turma-sem-sala-${turma.id}`, tipo: "turma-sem-sala", detalhe: `Nenhuma sala de referência na ${turma.turno.toLowerCase()}` })
  }
  const cadeiras = cadeirasDaTurma(turma)
  if (turma.alunos != null && cadeiras !== null && turma.alunos > cadeiras) {
    lista.push({ ...base, id: `acima-capacidade-${turma.id}`, tipo: "acima-capacidade", detalhe: `${turma.alunos} alunos na ${turma.sala} (${cadeiras} cadeiras)` })
  }
  if (turma.alunos == null) {
    lista.push({ ...base, id: `sem-estimativa-${turma.id}`, tipo: "sem-estimativa", detalhe: "Quantidade de alunos ainda não informada" })
  }
  // Aulas sem sala do protótipo, que ainda vivem na lista fixa, e as que a tela escreveu na turma.
  // A turma que veio do banco só tem o que o banco diz: a lista fixa é do protótipo.
  if (!turma.doBanco) {
    for (const p of pendenciasDoFixture) {
      if (p.tipo === "aula-sem-sala" && p.turma === turma.codigo) lista.push({ ...p, href: base.href })
    }
  }
  for (const a of turma.aulasSemSala ?? []) {
    lista.push({
      ...base,
      id: `aula-sem-sala-${turma.id}-${a.id}`,
      tipo: "aula-sem-sala",
      turno: a.turno,
      detalhe: `${a.disciplina}, ${a.quando} (${a.motivo.toLowerCase()})`,
    })
  }
  return lista
}

export const motivoDaPendencia: Record<PendenciaDaImportacao["motivo"], string> = {
  aula_manual: "a turma tem aula feita à mão nesse horário ou nessa disciplina",
  choque_no_pdf: "o PDF põe outra aula da turma nessa faixa",
}

function daImportacao(p: PendenciaDaImportacao, i: number, turmas: Turma[]): Pendencia {
  const [, codigo, turnoDoNome] = /^(.*) (Manhã|Tarde|Noite)$/.exec(p.turma) ?? [null, p.turma, null]
  const turma = turmas.find((t) => t.codigo.toLowerCase() === codigo.toLowerCase() && (!turnoDoNome || t.turno === turnoDoNome))
  return {
    id: `conflito-horario-${i}-${p.aulaManualId}`,
    tipo: "conflito-horario",
    turma: turma?.codigo ?? codigo,
    curso: turma?.curso ?? null,
    turno: (turma?.turno ?? turnoDoNome ?? "Manhã") as Turno,
    href: turma ? hrefDaTurma(turma) : undefined,
    detalhe: `${p.disciplina}, ${p.dia.toLowerCase()}-feira, ${ordinais(p.faixas)} aula: não entrou, ${motivoDaPendencia[p.motivo]}`,
  }
}

const ordemDosTipos: Pendencia["tipo"][] = ["turma-sem-sala", "acima-capacidade", "aula-sem-sala", "conflito-horario", "eventualidade-sem-ocorrencia", "sem-estimativa"]

export function pendenciasDasTurmas(turmas: Turma[], daImport: PendenciaDaImportacao[] = []): Pendencia[] {
  const todas = [...turmas.flatMap(daTurma), ...daImport.map((p, i) => daImportacao(p, i, turmas))]
  // Agrupadas por tipo, na ordem do protótipo; dentro do tipo, na ordem das turmas.
  return ordemDosTipos.flatMap((tipo) => todas.filter((p) => p.tipo === tipo))
}
