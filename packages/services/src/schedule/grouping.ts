/**
 * O PDF traz uma linha por faixa; o banco guarda uma aula com as faixas dela (`aula_faixa`). Faixas
 * seguidas da mesma disciplina, no mesmo dia e no mesmo laboratório, são uma aula só; um buraco
 * entre elas abre outra.
 */
import type { horario } from "@aloca/contracts"

export type GroupedLesson = {
  schoolClass: string
  turno: string
  courseAcronym: string
  disciplina: string
  dia: string
  /** Ordens das faixas, crescentes e sem repetição. */
  orders: number[]
  lab: string | null
}

export function groupLessons(lessons: horario.AulaImportada[]): GroupedLesson[] {
  const byKey = new Map<string, { base: horario.AulaImportada; orders: Set<number> }>()
  for (const l of lessons) {
    const key = [l.schoolClass, l.turno, l.courseAcronym, l.disciplina, l.dia, l.lab ?? ""].join("|")
    const entry = byKey.get(key)
    if (entry) entry.orders.add(l.order)
    else byKey.set(key, { base: l, orders: new Set([l.order]) })
  }

  const groups: GroupedLesson[] = []
  for (const { base, orders } of byKey.values()) {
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
        lab: base.lab,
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
