/**
 * O PDF traz uma linha por faixa; o banco guarda uma aula com as faixas dela (`aula_faixa`). Faixas
 * seguidas da mesma disciplina, no mesmo dia e no mesmo laboratório, são uma aula só; um buraco
 * entre elas abre outra.
 *
 * A turma dividida em laboratórios na mesma faixa (RF021) vem em duas linhas da mesma disciplina,
 * uma por laboratório, cada uma com o seu docente. Cada grupo é uma aula, com o laboratório e o
 * docente dele (`dividida`): a importação grava os docentes na própria aula (`aula_docente`).
 */
import type { horario } from "@aloca/contracts"

import { juntarLaboratorios, laboratoriosDaAula } from "../allocation/room-use"
import { teacherNames } from "./records"

export type GroupedLesson = {
  schoolClass: string
  turno: string
  courseAcronym: string
  disciplina: string
  dia: string
  /** Ordens das faixas, crescentes e sem repetição. */
  orders: number[]
  /** O laboratório da aula; nulo fora de laboratório. */
  lab: string | null
  /** Os docentes das linhas da aula, como o PDF os escreve, sem repetir. */
  docentes: string[]
  /** A disciplina está em outro laboratório numa das faixas: a turma é dividida (RF021). */
  dividida: boolean
}

/** O mesmo laboratório em qualquer caixa e, se forem vários na linha, em qualquer ordem. */
export const chaveDoLaboratorio = (lab: string | null) => (juntarLaboratorios(laboratoriosDaAula(lab)) ?? "").toLowerCase()

type Grupo = { base: horario.AulaImportada; lab: string | null; docentes: string[] }

function juntarDocentes(docentes: string[], nomes: string[]) {
  for (const nome of nomes) {
    if (!docentes.some((d) => d.toLowerCase() === nome.toLowerCase())) docentes.push(nome)
  }
}

export function groupLessons(lessons: horario.AulaImportada[]): GroupedLesson[] {
  // 1. Os laboratórios de cada faixa da disciplina: duas linhas em laboratórios diferentes na mesma
  // faixa são a turma dividida. A linha sem laboratório numa faixa que tem laboratório fica com o
  // primeiro deles, como antes: não há grupo sem sala ao lado de um grupo de laboratório.
  const porFaixa = new Map<string, horario.AulaImportada[]>()
  for (const l of lessons) {
    const key = [l.schoolClass, l.turno, l.courseAcronym, l.disciplina, l.dia, l.order].join("|")
    porFaixa.set(key, [...(porFaixa.get(key) ?? []), l])
  }

  // 2. Faixas seguidas no mesmo laboratório são uma aula. Cada faixa guarda os docentes dela e se a
  // turma está dividida nela; a aula fica com os das faixas que tem.
  type Faixa = { docentes: string[]; dividida: boolean }
  const byKey = new Map<string, { base: horario.AulaImportada; lab: string | null; faixas: Map<number, Faixa> }>()
  for (const linhas of porFaixa.values()) {
    const grupos = new Map<string, Grupo>()
    for (const l of linhas.filter((x) => x.lab)) {
      const chave = chaveDoLaboratorio(l.lab)
      const grupo = grupos.get(chave) ?? { base: l, lab: juntarLaboratorios(laboratoriosDaAula(l.lab)), docentes: [] }
      juntarDocentes(grupo.docentes, teacherNames(l.docente))
      grupos.set(chave, grupo)
    }
    const semLab = linhas.filter((x) => !x.lab)
    if (semLab.length) {
      const primeiro: Grupo = grupos.values().next().value ?? { base: semLab[0], lab: null, docentes: [] }
      for (const l of semLab) juntarDocentes(primeiro.docentes, teacherNames(l.docente))
      grupos.set(chaveDoLaboratorio(primeiro.lab), primeiro)
    }
    for (const [chave, { base, lab, docentes }] of grupos) {
      const key = [base.schoolClass, base.turno, base.courseAcronym, base.disciplina, base.dia, chave].join("|")
      const entry = byKey.get(key) ?? { base, lab, faixas: new Map<number, Faixa>() }
      entry.faixas.set(base.order, { docentes, dividida: grupos.size > 1 })
      byKey.set(key, entry)
    }
  }

  const groups: GroupedLesson[] = []
  for (const { base, lab, faixas } of byKey.values()) {
    const sorted = [...faixas.keys()].sort((a, b) => a - b)
    let run: number[] = []
    const flush = () => {
      if (!run.length) return
      const docentes: string[] = []
      for (const o of run) juntarDocentes(docentes, faixas.get(o)!.docentes)
      groups.push({
        schoolClass: base.schoolClass,
        turno: base.turno,
        courseAcronym: base.courseAcronym,
        disciplina: base.disciplina,
        dia: base.dia,
        orders: run,
        lab,
        docentes,
        dividida: run.some((o) => faixas.get(o)!.dividida),
      })
      run = []
    }
    for (const order of sorted) {
      if (run.length && order !== run[run.length - 1] + 1) flush()
      run.push(order)
    }
    flush()
  }
  return groups
}
