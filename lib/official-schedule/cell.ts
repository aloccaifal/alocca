export type ParsedCell = {
  disciplina: string | null
  teachers: string[]
  lab: string | null
  review: boolean
}

const LAB = /(^|\s)(LAB\.?|LABIM|LABORAT[ÓO]RIO|SALA)\b/i
/**
 * Linha que abre o nome por extenso de um laboratório, que pode continuar nas linhas de baixo
 * ("LABORATÓRIO DE" / "ELETRICIDADE", "Lab de Eletrônica" / "Analógia e…", "LAB MULTIDISCIPLINA"). Código curto
 * ("LAB. CAD 1", "LaBIM I") só vale como laboratório na última linha: no meio da célula, o que vem
 * depois dele ainda é disciplina e docente.
 */
const LAB_START = /^(LABORAT[ÓO]RIO\b|LAB\s+(DE\b|\p{L}{4,}))/iu
/** Linha que termina num conectivo não fecha a disciplina: "LABORATÓRIO DE", "ENSINO DE". */
const ENDS_IN_CONNECTOR = /\s(DE|DA|DO|DAS|DOS|E|EM|A|O|AO|PARA|COM|NA|NO)$/i
/** Duas linhas a menos de 1 pt de altura uma da outra estão na mesma linha da página. */
const SAME_LINE = 1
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
  // O laboratório por extenso pode ocupar mais de uma linha: do lugar onde ele começa até o fim é
  // laboratório. Na 1ª linha é a disciplina ("LABORATÓRIO DE CIRCUITOS"), e na 2ª ainda pode ser a
  // disciplina continuando, então ele só abre a partir da 3ª.
  let lab: string | null = null
  let body = original
  let rowYs = ys.length === original.length ? ys : []
  // Depois de linha terminada em conectivo ("BÁSICAS DE" / "LABORATÓRIO"), é a disciplina continuando.
  const labStart = original.findIndex((l, i) => i >= 2 && LAB_START.test(l) && !ENDS_IN_CONNECTOR.test(original[i - 1]))
  const from = labStart >= 0 ? labStart : original.length > 1 && LAB.test(original[original.length - 1]) ? original.length - 1 : -1
  if (from > 0) {
    lab = original.slice(from).join(" ")
    body = original.slice(0, from)
    rowYs = rowYs.slice(0, from)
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
  if (rowYs.length === body.length && body.length > 2) {
    const inOrder: number[] = []
    for (let i = 1; i < rowYs.length; i++) inOrder.push(rowYs[i] - rowYs[i - 1])
    const gaps = inOrder.map((gap, i) => ({ pos: i + 1, gap })).sort((a, b) => b.gap - a.gap)
    cut = gaps[0].pos
    const second = gaps.length > 1 ? gaps[1].gap : 0
    lightCut = second > 0 && gaps[0].gap >= second * 1.3
    // Sem vão que se destaque, a disciplina é a parte com a altura de linha dela, e o docente começa
    // na primeira linha cujo vão foge dessa altura em mais de 10% — às vezes para menos, porque a
    // fonte do docente é outra. Medido no PDF real: "LABORATÓRIO DE / ELETRÔNICA / ANALÓGICA /
    // DANIEL FERREIRA" tem vãos 8,04 · 8,04 · 3,85.
    if (!lightCut) {
      const lineHeight = inOrder[0]
      const differs = inOrder.findIndex((gap, i) => i > 0 && Math.abs(gap - lineHeight) > lineHeight * 0.1)
      if (differs > 0) cut = differs + 1
    }
  }

  // A disciplina não termina num conectivo: a linha de baixo é dela. Se as duas linhas seguintes
  // estão na mesma altura (o docente ao lado da continuação), a continuação é a de baixo na ordem.
  if (cut < body.length && ENDS_IN_CONNECTOR.test(body[cut - 1])) {
    if (cut + 1 < body.length && rowYs.length === body.length && Math.abs(rowYs[cut + 1] - rowYs[cut]) < SAME_LINE) {
      body = [...body.slice(0, cut), body[cut + 1], body[cut], ...body.slice(cut + 2)]
    }
    cut += 1
  }

  const messy = body.some((l) => /\bLAB\.|\bLABIM\b/i.test(l)) || (lab !== null && (lab.match(/\bLAB/gi)?.length ?? 0) > 1)
  return {
    disciplina: body.slice(0, cut).join(" "),
    teachers: teacherAlt(body.slice(cut).join(" ")),
    lab: lab,
    // Duas linhas é a forma normal do documento. Mais que isso só é confiável se o vão
    // separou de verdade; uma linha só não tem docente. Célula sem docente sobrando, ou com texto
    // de laboratório misturado (código no meio, dois laboratórios no mesmo trecho), é entrelaçada:
    // a pessoa confere.
    review: (body.length > 2 && !lightCut) || cut >= body.length || messy,
  }
}
