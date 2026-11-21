/**
 * O PDF do horário oficial traz o nome do curso, nunca a sigla — e o cadastro (`criarCurso`) exige
 * uma de 2 a 8 caracteres `A-Z0-9`. Esta função produz a sugestão que a tela mostra editável.
 */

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
