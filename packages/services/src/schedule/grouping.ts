/**
 * O PDF traz uma linha por faixa; o banco guarda uma aula com as faixas dela (`aula_faixa`). Faixas
 * seguidas da mesma disciplina, no mesmo dia e nos mesmos laboratórios, são uma aula só; um buraco
 * entre elas abre outra.
 *
 * A turma dividida em dois laboratórios na mesma faixa (RF021) vem em duas linhas da mesma
 * disciplina, uma por laboratório. Ela é uma aula só, com os laboratórios juntos em
 * `laboratorio_no_horario` ("LAB. 1-04 (30) / LAB 1-03 (30)") e uma alocação por laboratório,
 * como a semente e a modelagem já fazem.
 */
import type { horario } from "@aloca/contracts"

import { juntarLaboratorios } from "../allocation/room-use"

export type GroupedLesson = {
  schoolClass: string
  turno: string
  courseAcronym: string
  disciplina: string
  dia: string
  /** Ordens das faixas, crescentes e sem repetição. */
  orders: number[]
  /** Os laboratórios da aula, juntos; nulo fora de laboratório. */
  lab: string | null
}

export function groupLessons(lessons: horario.AulaImportada[]): GroupedLesson[] {
  // 1. Os laboratórios de cada faixa da disciplina: duas linhas na mesma faixa são a turma dividida.
  const porFaixa = new Map<string, { base: horario.AulaImportada; labs: string[] }>()
  for (const l of lessons) {
    const key = [l.schoolClass, l.turno, l.courseAcronym, l.disciplina, l.dia, l.order].join("|")
    const entry = porFaixa.get(key)
    if (!entry) porFaixa.set(key, { base: l, labs: l.lab ? [l.lab] : [] })
    else if (l.lab && !entry.labs.some((x) => x.toLowerCase() === l.lab!.toLowerCase())) entry.labs.push(l.lab)
  }

  // 2. Faixas seguidas com os mesmos laboratórios são uma aula.
  const byKey = new Map<string, { base: horario.AulaImportada; lab: string | null; orders: Set<number> }>()
  for (const { base, labs } of porFaixa.values()) {
    const lab = juntarLaboratorios(labs)
    const key = [base.schoolClass, base.turno, base.courseAcronym, base.disciplina, base.dia, lab ?? ""].join("|")
    const entry = byKey.get(key)
    if (entry) entry.orders.add(base.order)
    else byKey.set(key, { base, lab, orders: new Set([base.order]) })
  }

  const groups: GroupedLesson[] = []
  for (const { base, lab, orders } of byKey.values()) {
    const sorted = [...orders].sort((a, b) => a - b)
    let run: number[] = []
    const flush = () => {
      if (!run.length) return
      groups.push({
        schoolClass: base.schoolClass,
        turno: base.turno,
        courseAcronym: base.courseAcronym,
        disciplina: base.disciplina,
        dia: base.dia,
        orders: run,
        lab,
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
