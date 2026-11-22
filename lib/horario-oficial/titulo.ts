import type { NivelCurso } from "@/components/registry/registry-data"

export type TituloInterpretado = {
  tipo: "capa" | "turma"
  curso: string
  nivel: NivelCurso | null
  /** O nível saiu de uma palavra do título (PROEJA, SUBSEQUENTE, LICENCIATURA), não do formato do código. */
  nivelPorPalavra: boolean
  identificador: string
  reoferta: boolean
  nomeTurma: string
}

const SECAO = /^(CURSOS?|COORDENA[ÇC][ÃA]O|DIRE[ÇC][ÃA]O|DEPARTAMENTO)\s+(DE\s+)?/i
const PREFIXO_NIVEL = /^(PROEJA|SUBSEQUENTE)\s+EM\s+|^(LICENCIATURA|LIC\.|BACHARELADO)(\s+EM)?\s+/i
const SO_NIVEL = /^(SUBSEQUENTES?|PROEJA|CURSOS?)$/i

/** Turma de código: curso (1º dígito), turno (2º), ano (3º), subturma (letra). Ex.: 421C. */
const CODIGO_TURMA = /^\d{3}[A-Z]$/
/** Superior não tem código: é por período — "1º P", "3º PERIODO". */
const PERIODO = /^\d+\s*º?\s*(P|PER[IÍ]ODO)$/

/**
 * O nível vem do título, nesta ordem de confiança: primeiro a palavra que o próprio documento escreve
 * (PROEJA, SUBSEQUENTE, LICENCIATURA/BACHARELADO); depois o formato da cauda, que separa os dois que
 * o título não nomeia — código `NNN+letra` é técnico integrado, `Nº P`/`Nº Período` é superior.
 */
function nivelDe(titulo: string, cauda: string): { nivel: NivelCurso | null; porPalavra: boolean } {
  const t = titulo.toUpperCase()
  const r = cauda.trim().toUpperCase()
  if (/\bPROEJA\b/.test(t)) return { nivel: "PROEJA", porPalavra: true }
  if (/\bSUBSEQUENT/.test(t)) return { nivel: "Subsequente", porPalavra: true }
  if (/^(LICENCIATURA|LIC\.?|BACHARELADO)/.test(t)) return { nivel: "Superior", porPalavra: true }
  if (PERIODO.test(r)) return { nivel: "Superior", porPalavra: false }
  if (CODIGO_TURMA.test(r)) return { nivel: "Técnico integrado", porPalavra: false }
  return { nivel: null, porPalavra: false }
}

function classificarCauda(cauda: string): { identificador: string; reoferta: boolean } {
  const t = cauda.trim().toUpperCase()
  if (!t) return { identificador: "", reoferta: false }
  if (/^\d{3}[A-Z]$/.test(t)) return { identificador: t, reoferta: false }
  if (t === "REOFERTA") return { identificador: "Reoferta", reoferta: true }
  const periodo = t.match(/^(\d+)\s*º?\s*(P|PER[IÍ]ODO)$/)
  if (periodo) return { identificador: `${periodo[1]}º Período`, reoferta: false }
  if (/^[A-ZÀ-Ü][A-ZÀ-Ü\s]*$/.test(t)) return { identificador: t, reoferta: false }
  return { identificador: "", reoferta: false }
}

export function interpretarTitulo(titulo: string): TituloInterpretado {
  const nome = titulo.replace(/\s+/g, " ").trim()
  const secao = SECAO.test(nome)
  const semSecao = nome.replace(SECAO, "")
  const comCauda = semSecao.match(/^([\s\S]*)[-–]([\s\S]*)$/)
  const cabeca = comCauda ? comCauda[1] : semSecao
  const cauda = comCauda ? comCauda[2] : ""
  const { identificador, reoferta } = classificarCauda(cauda)
  const { nivel, porPalavra } = nivelDe(nome, cauda)
  const cursoBruto = cabeca.trim().replace(PREFIXO_NIVEL, "").trim()
  const curso = SO_NIVEL.test(cursoBruto) ? "" : cursoBruto
  return {
    tipo: identificador && !secao ? "turma" : "capa",
    curso,
    nivel,
    nivelPorPalavra: porPalavra,
    identificador,
    reoferta,
    nomeTurma: nome,
  }
}
