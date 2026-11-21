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

  let corte = 1
  if (ys.length === originais.length && corpo.length > 2) {
    const alturas = ys.slice(0, corpo.length)
    let maior = -1
    for (let i = 1; i < alturas.length; i++) {
      const vao = alturas[i] - alturas[i - 1]
      if (vao > maior) {
        maior = vao
        corte = i
      }
    }
  }

  return {
    disciplina: corpo.slice(0, corte).join(" "),
    docentes: docentee(corpo.slice(corte).join(" ")),
    laboratorio,
    revisar: originais.length !== 2,
  }
}
