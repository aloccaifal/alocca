/**
 * O PDF do horário oficial traz o nome do curso, nunca a sigla — e o cadastro (`criarCurso`) exige
 * uma de 2 a 8 caracteres `A-Z0-9`. Esta função produz a sugestão que a tela mostra editável.
 */

import { normalizarTitulo } from "@/components/import/spreadsheet"

/** Palavras que aparecem no título de quase todo curso e não ajudam a identificá-lo. */
const GENERICO = new Set([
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

const MAXIMO = 8

function normalizar(nome: string): string[] {
  return nome
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
}

export function sugerirSigla(nome: string): string {
  const tokens = normalizar(nome)
  const identificadores = tokens.filter((t) => !GENERICO.has(t))
  // O primeiro nome que diz alguma coisa; se o título inteiro for genérico, o próprio nome serve.
  const base = identificadores[0] ?? tokens[0] ?? ""
  const sigla = base.slice(0, MAXIMO)
  // O cadastro recusa menos de 2; sem nada derivável, um espaço reservado editável na tela.
  return sigla.length >= 2 ? sigla : "NOVO"
}

/**
 * Chave que liga o nome como o PDF escreveu ao cadastro. É a mesma normalização que o conversor
 * usa, então o que a tela mostra e o que a escrita resolve não podem divergir.
 */
export function chaveDoNome(nome: string): string {
  return normalizarTitulo(nome)
}

function tokens(nome: string): string[] {
  return chaveDoNome(nome)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !GENERICO.has(t.toUpperCase()))
}

function distancia(a: string, b: string): number {
  let anterior = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const atual = [i]
    for (let j = 1; j <= b.length; j++) {
      atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    anterior = atual
  }
  return anterior[b.length]
}

/**
 * Curso do cadastro que tem tudo para ser o mesmo que o PDF escreveu de outro jeito — "ELETROTÉNICA"
 * sem o T, "LETRAS/ PORTUGUÊS" onde o cadastro diz só "Letras". Não casa por uma palavra solta
 * compartilhada: "Sistemas de Informação" não é "Desenvolvimento de Sistemas".
 */
export function sugerirCursoExistente<T extends { nome: string }>(nome: string, cursos: T[]): T | null {
  const meus = tokens(nome)
  if (!meus.length) return null
  const meuNome = chaveDoNome(nome).replace(/[^a-z0-9]/g, "")
  let melhor: { curso: T; pontos: number } | null = null
  for (const curso of cursos) {
    const deles = tokens(curso.nome)
    if (!deles.length) continue
    const nomeCadastro = chaveDoNome(curso.nome).replace(/[^a-z0-9]/g, "")
    const semelhanca = meuNome && nomeCadastro ? 1 - distancia(meuNome, nomeCadastro) / Math.max(meuNome.length, nomeCadastro.length) : 0
    const contido =
      (meus.every((t) => deles.includes(t)) && deles.length >= meus.length) ||
      (deles.every((t) => meus.includes(t)) && meus.length >= deles.length)
    const pontos = contido ? 1 : semelhanca
    if (pontos >= 0.8 && (!melhor || pontos > melhor.pontos)) melhor = { curso, pontos }
  }
  return melhor?.curso ?? null
}
