/**
 * HTML com escape automático, para montar os documentos sem biblioteca de
 * telas no servidor.
 *
 * Todo valor que entra num `html\`...\`` é escapado, menos o que já é `Html`
 * (outro trecho montado do mesmo jeito). Assim, o nome de uma turma ou de uma
 * atividade digitado na tela nunca vira marcação no PDF.
 */

/** Trecho de HTML já montado: entra sem escape em outro trecho. */
export class Html {
  constructor(readonly texto: string) {}
  toString() {
    return this.texto
  }
}

/** O que pode entrar num trecho: texto e número são escapados; nulo, indefinido e `false` não entram. */
export type Conteudo = Html | string | number | null | undefined | false | readonly Conteudo[]

const ENTIDADES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }

export function escapar(texto: string) {
  return texto.replace(/[&<>"']/g, (letra) => ENTIDADES[letra])
}

function emTexto(valor: Conteudo): string {
  if (valor === null || valor === undefined || valor === false) return ""
  if (valor instanceof Html) return valor.texto
  if (Array.isArray(valor)) return valor.map(emTexto).join("")
  return escapar(String(valor))
}

/** Monta um trecho de HTML, escapando os valores. */
export function html(partes: TemplateStringsArray, ...valores: Conteudo[]): Html {
  let texto = partes[0]
  valores.forEach((valor, i) => {
    texto += emTexto(valor) + partes[i + 1]
  })
  return new Html(texto)
}
