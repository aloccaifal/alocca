export type ParsedCell = {
  disciplina: string | null
  teachers: string[]
  lab: string | null
  review: boolean
}

const LAB = /(^|\s)(LAB\.?|LABORAT[ÓO]RIO|SALA)\b/i
// Coisa que aparece escrito na grade mas não é aula de ninguém.
const NOT_A_LESSON = /REUNI[ÃA]O PEDAG|PROFESSOR COORDENAD|COORDENA[ÇC][ÃA]O|^NDE\b|CHEFIA/i

const teacherAlt = (text: string) =>
  text
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean)

export function parseCell(rows: string[], ys: number[] = []): ParsedCell {
  const original = rows.map((l) => l.trim()).filter(Boolean)
  if (!original.length) return { disciplina: null, teachers: [], lab: null, review: false }
  if (original.some((l) => NOT_A_LESSON.test(l)))
    return { disciplina: null, teachers: [], lab: null, review: false }

  // 273 dos 1.918 blocos do documento terminam com o laboratório da aula.
  let lab: string | null = null
  let body = original
  if (original.length > 1 && LAB.test(original[original.length - 1])) {
    lab = original[original.length - 1]
    body = original.slice(0, -1)
  }

  if (!body.length)
    return { disciplina: null, teachers: [], lab, review: true }
  if (body.length === 1)
    return { disciplina: body[0], teachers: [], lab, review: true }

  // Corte medido na página: o documento separa disciplina de docente com um vão maior.
  // Medido em 316 células com mais de duas linhas: 258 têm vão pelo menos 30% maior que o
  // segundo vão; as 58 restantes vêm com espaçamento uniforme, onde a fronteira não existe.
  let cut = 1
  let lightCut = false
  if (ys.length === original.length && body.length > 2) {
    const heights = ys.slice(0, body.length)
    const gaps: { pos: number; gap: number }[] = []
    for (let i = 1; i < heights.length; i++) gaps.push({ pos: i, gap: heights[i] - heights[i - 1] })
    gaps.sort((a, b) => b.gap - a.gap)
    cut = gaps[0].pos
    const second = gaps.length > 1 ? gaps[1].gap : 0
    lightCut = second > 0 && gaps[0].gap >= second * 1.3
  }

  return {
    disciplina: body.slice(0, cut).join(" "),
    teachers: teacherAlt(body.slice(cut).join(" ")),
    lab: lab,
    // Duas linhas é a forma normal do documento. Mais que isso só é confiável se o vão
    // separou de verdade; uma linha só não tem docente.
    review: body.length > 2 && !lightCut,
  }
}
