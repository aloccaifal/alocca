import type { NivelCurso } from "@/components/registry/registry-data"

export type TituloInterpretado = {
  tipo: "capa" | "turma"
  curso: string
  nivel: NivelCurso | null
  identificador: string
  reoferta: boolean
  nomeTurma: string
}

const SECAO = /^(CURSOS?|COORDENA[ÇC][ÃA]O|DIRE[ÇC][ÃA]O|DEPARTAMENTO)\s+(DE\s+)?/i
const PREFIXO_NIVEL = /^(PROEJA|SUBSEQUENTE)\s+EM\s+|^(LICENCIATURA|LIC\.|BACHARELADO)(\s+EM)?\s+/i
const SO_NIVEL = /^(SUBSEQUENTES?|PROEJA|CURSOS?)$/i

function nivelDe(titulo: string): NivelCurso | null {
  if (/\bPROEJA\b/.test(titulo)) return "PROEJA"
  if (/\bSUBSEQUENT/.test(titulo)) return "Subsequente"
  if (/^(LICENCIATURA|LIC\.?|BACHARELADO)/.test(titulo)) return "Superior"
  return null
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
  const miudo = nome.toUpperCase()
  const nivel = nivelDe(miudo)
  const secao = SECAO.test(nome)
  const semSecao = nome.replace(SECAO, "")
  const comCauda = semSecao.match(/^([\s\S]*)[-–]([\s\S]*)$/)
  const cabeca = comCauda ? comCauda[1] : semSecao
  const cauda = comCauda ? comCauda[2] : ""
  const { identificador, reoferta } = classificarCauda(cauda)
  const cursoBruto = cabeca.trim().replace(PREFIXO_NIVEL, "").trim()
  const curso = SO_NIVEL.test(cursoBruto) ? "" : cursoBruto
  return {
    tipo: identificador && !secao ? "turma" : "capa",
    curso,
    nivel,
    identificador,
    reoferta,
    nomeTurma: nome,
  }
}
