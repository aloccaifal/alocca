/**
 * O PDF do horário escreve tudo em maiúsculas. Para gravar, disciplina, docente e curso ficam com a
 * primeira letra de cada palavra maiúscula: "Psicologia das Relações Humanas", "Física Geral III".
 * Texto que já veio com minúscula foi escrito assim de propósito e fica como está.
 */

/** Conectivos que ficam minúsculos no meio do nome. */
const CONNECTORS = new Set([
  "a", "à", "ao", "aos", "as", "às", "com", "da", "das", "de", "do", "dos", "e", "em", "na", "nas",
  "no", "nos", "o", "os", "para", "pela", "pelo", "por", "sem", "sob", "um", "uma",
])

/** Siglas que aparecem no horário e ficam em maiúsculas. */
const ACRONYMS = new Set(["TCC", "EJA", "PROEJA", "TI", "CAD", "BIM", "IFAL", "ABNT", "NBR", "PCC", "EAD", "CNC", "CLP"])

const ROMAN = /^(?=[IVXLC]+$)C{0,3}(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/

function capitalize(part: string): string {
  return part.charAt(0).toLocaleUpperCase("pt-BR") + part.slice(1).toLocaleLowerCase("pt-BR")
}

function word(token: string, opensSegment: boolean): string {
  if (/\d/.test(token) || ACRONYMS.has(token) || ROMAN.test(token)) return token
  const lower = token.toLocaleLowerCase("pt-BR")
  if (!opensSegment && CONNECTORS.has(lower)) return lower
  return token.split("-").map(capitalize).join("-")
}

export function titleCase(text: string): string {
  if (/\p{Ll}/u.test(text)) return text
  let opens = true
  return text
    .split(/(\s+|\/)/)
    .map((token) => {
      if (token === "/") {
        opens = true
        return token
      }
      if (!token.trim()) return token
      const out = word(token, opens)
      opens = false
      return out
    })
    .join("")
}
