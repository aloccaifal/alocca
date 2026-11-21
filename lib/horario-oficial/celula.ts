export type CelulaInterpretada = {
  disciplina: string | null
  docentes: string[]
  laboratorio: string | null
  revisar: boolean
}

const LABORATORIO = /(^|\s)(LAB\.?|LABORAT[ÓO]RIO|SALA)\b/i
// Coisa que aparece escrito na grade mas não é aula de ninguém.
const NAO_E_AULA = /REUNI[ÃA]O PEDAG|PROFESSOR COORDENAD|COORDENA[ÇC][ÃA]O|^NDE\b|CHEFIA/i

const docentee = (texto: string) =>
  texto
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean)

export function interpretarCelula(linhas: string[], ys: number[] = []): CelulaInterpretada {
  const originais = linhas.map((l) => l.trim()).filter(Boolean)
  if (!originais.length) return { disciplina: null, docentes: [], laboratorio: null, revisar: false }
  if (originais.some((l) => NAO_E_AULA.test(l)))
    return { disciplina: null, docentes: [], laboratorio: null, revisar: false }

  // 273 dos 1.918 blocos do documento terminam com o laboratório da aula.
  let laboratorio: string | null = null
  let corpo = originais
  if (originais.length > 1 && LABORATORIO.test(originais[originais.length - 1])) {
    laboratorio = originais[originais.length - 1]
    corpo = originais.slice(0, -1)
  }

  if (!corpo.length)
    return { disciplina: null, docentes: [], laboratorio, revisar: true }
  if (corpo.length === 1)
    return { disciplina: corpo[0], docentes: [], laboratorio, revisar: true }

  // Corte medido na página: o documento separa disciplina de docente com um vão maior.
  // Medido em 316 células com mais de duas linhas: 258 têm vão pelo menos 30% maior que o
  // segundo vão; as 58 restantes vêm com espaçamento uniforme, onde a fronteira não existe.
  let corte = 1
  let corteClaro = false
  if (ys.length === originais.length && corpo.length > 2) {
    const alturas = ys.slice(0, corpo.length)
    const vaos: { pos: number; vao: number }[] = []
    for (let i = 1; i < alturas.length; i++) vaos.push({ pos: i, vao: alturas[i] - alturas[i - 1] })
    vaos.sort((a, b) => b.vao - a.vao)
    corte = vaos[0].pos
    const segundo = vaos.length > 1 ? vaos[1].vao : 0
    corteClaro = segundo > 0 && vaos[0].vao >= segundo * 1.3
  }

  return {
    disciplina: corpo.slice(0, corte).join(" "),
    docentes: docentee(corpo.slice(corte).join(" ")),
    laboratorio,
    // Duas linhas é a forma normal do documento. Mais que isso só é confiável se o vão
    // separou de verdade; uma linha só não tem docente.
    revisar: corpo.length > 2 && !corteClaro,
  }
}
