import type { Turno } from "@/components/classes/classes-data"
import { dias } from "@/components/classes/detail-data"
import type { AulaConvertida, ResultadoConversao, TurmaConvertida } from "@/lib/horario-oficial/conversor"

export type GrupoConferencia = {
  chave: string
  codigo: string
  curso: string
  turno: Turno
  aulas: AulaConvertida[]
  revisar: number
}

export type ResumoConferencia = {
  turmas: number
  aulas: number
  revisar: number
  descompassos: number
  problemas: number
  ignoradas: number
  semAula: number
}

const ORDEM_DIA = new Map<string, number>(dias.map((d, i) => [d, i]))

export function gruposDaConferencia(aulas: AulaConvertida[]): GrupoConferencia[] {
  const grupos = new Map<string, GrupoConferencia>()
  for (const convertida of aulas) {
    const { codigo, turno } = convertida.aula
    const chave = `${codigo.toLowerCase()}|${turno}`
    let grupo = grupos.get(chave)
    if (!grupo) {
      grupo = {
        chave,
        codigo,
        curso: convertida.aula.curso,
        turno,
        aulas: [],
        revisar: 0,
      }
      grupos.set(chave, grupo)
    }
    grupo.aulas.push(convertida)
    if (convertida.estado === "revisar") grupo.revisar += 1
  }
  const lista = [...grupos.values()]
  for (const grupo of lista)
    grupo.aulas.sort(
      (a, b) =>
        (ORDEM_DIA.get(a.aula.dia) ?? 0) - (ORDEM_DIA.get(b.aula.dia) ?? 0) ||
        a.aula.faixa - b.aula.faixa,
    )
  return lista.sort(
    (a, b) =>
      a.curso.localeCompare(b.curso, "pt-BR") ||
      a.codigo.localeCompare(b.codigo, "pt-BR") ||
      a.turno.localeCompare(b.turno, "pt-BR"),
  )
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
