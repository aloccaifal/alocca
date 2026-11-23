/**
 * O PDF do horário oficial traz o nome do curso, nunca a sigla — e o cadastro (`criarCurso`) exige
 * uma de 2 a 8 caracteres `A-Z0-9`. Esta função produz a sugestão que a tela mostra editável.
 */

import { normalizarTitulo } from "@/components/import/spreadsheet"

/** Palavras que aparecem no título de quase todo curso e não ajudam a identificá-lo. */
const GENERIC = new Set([
  "CURSO",
  "DE",
  "DA",
  "DO",
  "DAS",
  "DOS",
  "E",
  "EM",
  "SUPERIOR",
  "BACHARELADO",
  "TECNOLOGIA",
  "LICENCIATURA",
  "TECNICO",
])

const MAX = 8

function normalize(name: string): string[] {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
}

export function suggestAcronym(name: string): string {
  const tokens = normalize(name)
  const identifiers = tokens.filter((t) => !GENERIC.has(t))
  // O primeiro nome que diz alguma coisa; se o título inteiro for genérico, o próprio nome serve.
  const base = identifiers[0] ?? tokens[0] ?? ""
  const acronym = base.slice(0, MAX)
  // O cadastro recusa menos de 2; sem nada derivável, um espaço reservado editável na tela.
  return acronym.length >= 2 ? acronym : "NOVO"
}

/**
 * Chave que liga o nome como o PDF escreveu ao cadastro. É a mesma normalização que o conversor
 * usa, então o que a tela mostra e o que a escrita resolve não podem divergir.
 */
export function nameKey(name: string): string {
  return normalizarTitulo(name)
}

function tokens(name: string): string[] {
  return nameKey(name)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !GENERIC.has(t.toUpperCase()))
}

function distance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    previous = current
  }
  return previous[b.length]
}

/**
 * Curso do cadastro que tem tudo para ser o mesmo que o PDF escreveu de outro jeito — "ELETROTÉNICA"
 * sem o T, "LETRAS/ PORTUGUÊS" onde o cadastro diz só "Letras". Não casa por uma palavra solta
 * compartilhada: "Sistemas de Informação" não é "Desenvolvimento de Sistemas".
 */
export function suggestExistingCourse<T extends { nome: string }>(name: string, courses: T[]): T | null {
  const my = tokens(name)
  if (!my.length) return null
  const myName = nameKey(name).replace(/[^a-z0-9]/g, "")
  let best: { curso: T; points: number } | null = null
  for (const course of courses) {
    const theirs = tokens(course.nome)
    if (!theirs.length) continue
    const registryName = nameKey(course.nome).replace(/[^a-z0-9]/g, "")
    const similarity = myName && registryName ? 1 - distance(myName, registryName) / Math.max(myName.length, registryName.length) : 0
    const contained =
      (my.every((t) => theirs.includes(t)) && theirs.length >= my.length) ||
      (theirs.every((t) => my.includes(t)) && my.length >= theirs.length)
    const points = contained ? 1 : similarity
    if (points >= 0.8 && (!best || points > best.points)) best = { curso: course, points }
  }
  return best?.curso ?? null
}
