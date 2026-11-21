import type { ResultadoConversao, TurmaConvertida } from "@/lib/horario-oficial/conversor"

export type ResumoConferencia = {
  turmas: number
  aulas: number
  revisar: number
  descompassos: number
  problemas: number
  ignoradas: number
  semAula: number
}

/**
 * Códigos de turma sem nenhuma aula em nenhum turno. Um grupo sem aula pode ser só o registro
 * de um problema (curso não cadastrado) enquanto o mesmo código tem aulas no outro turno —
 * chamar isso de "grade vazia" seria mentira.
 */
export function codigosSemNenhumaAula(turmas: TurmaConvertida[]): string[] {
  const comAula = new Set(turmas.filter((t) => t.aulas.length).map((t) => t.codigo.toLowerCase()))
  return [...new Set(turmas.filter((t) => !comAula.has(t.codigo.toLowerCase())).map((t) => t.codigo))]
}

export function resumoConferencia(resultado: ResultadoConversao): ResumoConferencia {
  return {
    // Uma turma pode aparecer em dois turnos; o resumo conta turmas, não grupos.
    turmas: new Set(resultado.turmas.map((t) => t.codigo.toLowerCase())).size,
    aulas: resultado.aulas.length,
    revisar: resultado.aulas.filter((a) => a.estado === "revisar").length,
    descompassos: resultado.aulas.filter((a) => a.descompasso).length,
    problemas: resultado.problemas.length,
    ignoradas: resultado.ignoradas.length,
    semAula: codigosSemNenhumaAula(resultado.turmas).length,
  }
}
