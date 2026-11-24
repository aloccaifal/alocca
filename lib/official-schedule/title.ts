import type { NivelCurso } from "@/components/registry/registry-data"

export type ParsedTitle = {
  type: "capa" | "turma"
  curso: string
  nivel: NivelCurso | null
  /** O nível saiu de uma palavra do título (PROEJA, SUBSEQUENTE, LICENCIATURA), não do formato do código. */
  levelByWord: boolean
  identifier: string
  reoffer: boolean
  schoolClassName: string
  /**
   * O curso como o título escreve, com o nível quando ele vem por palavra: "SUBSEQUENTE EM MECÂNICA",
   * "LICENCIATURA EM QUÍMICA". É o que separa cursos de mesmo nome e nível diferente.
   */
  fullCourse: string
}

/** O nome do curso sem o nível que vem na frente ("Subsequente em Mecânica" → "Mecânica"). */
export function courseWithoutLevel(name: string): string {
  return name.replace(/\s+/g, " ").trim().replace(LEVEL_PREFIX, "").trim()
}

const SECTION = /^(CURSOS?|COORDENA[ÇC][ÃA]O|DIRE[ÇC][ÃA]O|DEPARTAMENTO)\s+(DE\s+)?/i
const LEVEL_PREFIX = /^(PROEJA|SUBSEQUENTE)\s+EM\s+|^(LICENCIATURA|LIC\.|BACHARELADO)(\s+EM)?\s+/i
const LEVEL_ONLY = /^(SUBSEQUENTES?|PROEJA|CURSOS?)$/i

/** Turma de código: curso (1º dígito), turno (2º), ano (3º), subturma (letra). Ex.: 421C. */
const CLASS_CODE = /^\d{3}[A-Z]$/
/** Superior não tem código: é por período — "1º P", "3º PERIODO". */
const PERIOD = /^\d+\s*º?\s*(P|PER[IÍ]ODO)$/

/**
 * O nível vem do título, nesta ordem de confiança: primeiro a palavra que o próprio documento escreve
 * (PROEJA, SUBSEQUENTE, LICENCIATURA/BACHARELADO); depois o formato da cauda, que separa os dois que
 * o título não nomeia — código `NNN+letra` é técnico integrado, `Nº P`/`Nº Período` é superior.
 */
function levelOf(title: string, tail: string): { nivel: NivelCurso | null; byWord: boolean } {
  const t = title.toUpperCase()
  const r = tail.trim().toUpperCase()
  if (/\bPROEJA\b/.test(t)) return { nivel: "PROEJA", byWord: true }
  if (/\bSUBSEQUENT/.test(t)) return { nivel: "Subsequente", byWord: true }
  if (/^(LICENCIATURA|LIC\.?|BACHARELADO)/.test(t)) return { nivel: "Superior", byWord: true }
  if (PERIOD.test(r)) return { nivel: "Superior", byWord: false }
  if (CLASS_CODE.test(r)) return { nivel: "Técnico integrado", byWord: false }
  return { nivel: null, byWord: false }
}

function classifyTail(tail: string): { identifier: string; reoffer: boolean } {
  const t = tail.trim().toUpperCase()
  if (!t) return { identifier: "", reoffer: false }
  if (/^\d{3}[A-Z]$/.test(t)) return { identifier: t, reoffer: false }
  if (t === "REOFERTA") return { identifier: "Reoferta", reoffer: true }
  const period = t.match(/^(\d+)\s*º?\s*(P|PER[IÍ]ODO)$/)
  if (period) return { identifier: `${period[1]}º Período`, reoffer: false }
  if (/^[A-ZÀ-Ü][A-ZÀ-Ü\s]*$/.test(t)) return { identifier: t, reoffer: false }
  return { identifier: "", reoffer: false }
}

export function parseTitle(title: string): ParsedTitle {
  const name = title.replace(/\s+/g, " ").trim()
  const section = SECTION.test(name)
  const withoutSection = name.replace(SECTION, "")
  const withTail = withoutSection.match(/^([\s\S]*)[-–]([\s\S]*)$/)
  const head = withTail ? withTail[1] : withoutSection
  const tail = withTail ? withTail[2] : ""
  const { identifier, reoffer } = classifyTail(tail)
  const { nivel: level, byWord } = levelOf(name, tail)
  const rawCourse = head.trim().replace(LEVEL_PREFIX, "").trim()
  const course = LEVEL_ONLY.test(rawCourse) ? "" : rawCourse
  const fullCourse = course && byWord && LEVEL_PREFIX.test(head.trim()) ? head.trim() : course
  return {
    type: identifier && !section ? "turma" : "capa",
    curso: course,
    nivel: level,
    levelByWord: byWord,
    identifier: identifier,
    reoffer: reoffer,
    schoolClassName: name,
    fullCourse,
  }
}
