import { gradeDaTurma } from "../classes/detail-logic"
import type { Turma } from "../classes/classes-data"
import type { Sala } from "./rooms-data"

export function defeitosDaSala(sala: Sala): string[] {
  return Object.entries(sala.itens)
    .filter(([, funciona]) => !funciona)
    .map(([nome]) => nome)
}

export function horariosOcupados(
  codigo: string,
  turma: Turma,
  todasAsTurmas: Turma[],
): Set<string> {
  const ocupados = new Set<string>()
  for (const outra of todasAsTurmas) {
    if (outra.id === turma.id || outra.turno !== turma.turno || outra.sala !== codigo) {
      continue
    }
    for (const aula of gradeDaTurma(outra)) {
      if (aula.tipo === "referencia") ocupados.add(`${aula.dia}-${aula.periodo}`)
    }
  }
  return ocupados
}
