import type { Turno } from "@/components/classes/classes-data"
import { dias } from "@/components/classes/detail-data"
import type { AulaConvertida, ResultadoConversao } from "@/lib/horario-oficial/conversor"
import type { ExtracaoDocumento } from "@/lib/horario-oficial/modelo"

export type RespostaExtrair = ExtracaoDocumento & {
  arquivo: { nome: string; bytes: number; sha256: string }
}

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

export async function enviarPdf(arquivo: File, paginas = "todas"): Promise<RespostaExtrair> {
  const resposta = await fetch(
    `/api/horario-oficial/extrair?paginas=${encodeURIComponent(paginas)}`,
    {
      method: "POST",
      headers: { "content-type": "application/pdf", "x-nome-arquivo": arquivo.name },
      body: arquivo,
    },
  )
  const corpo = await resposta.json().catch(() => null)
  if (!resposta.ok)
    throw new Error(corpo?.erro ?? `Não foi possível ler o PDF (HTTP ${resposta.status}).`)
  return corpo as RespostaExtrair
}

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

export function resumoConferencia(resultado: ResultadoConversao): ResumoConferencia {
  const turmas = new Set(resultado.aulas.map((a) => a.aula.codigo.toLowerCase()))
  for (const turma of resultado.turmasSemAula) turmas.add(turma.toLowerCase())
  return {
    turmas: turmas.size,
    aulas: resultado.aulas.length,
    revisar: resultado.aulas.filter((a) => a.estado === "revisar").length,
    descompassos: resultado.aulas.filter((a) => a.descompasso).length,
    problemas: resultado.problemas.length,
    ignoradas: resultado.ignoradas.length,
    semAula: resultado.turmasSemAula.length,
  }
}
