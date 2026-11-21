/**
 * Validação e utilidades da importação. Nada aqui depende de Node: a extração roda no navegador
 * da pessoa que abriu o PDF, então o arquivo nunca é enviado a lugar nenhum.
 */

/** Teto de sanidade: o documento oficial tem 1,4 MB; 25 MB é margem larga para edições futuras. */
export const LIMITE_BYTES = 25 * 1024 * 1024

/**
 * Problema com o arquivo escolhido, explicável a quem escolheu. Distinto de falha do pdfjs,
 * que a tela reporta em uma frase sem mensagem de biblioteca.
 */
export class ErroDeEntrada extends Error {}

export function hePdf(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false
  return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-"
}

/** WebCrypto, não `node:crypto`: roda no navegador e no Node, então os testes não mudam. */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as unknown as ArrayBuffer)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

// "todas", "2", "2,4-6", "5". Repetição some, ordem de quem pediu é preservada.
export function selecionarPaginas(especificacao: string, total: number): number[] {
  const spec = especificacao.trim().toLowerCase()
  if (!spec || spec === "todas") return Array.from({ length: total }, (_, i) => i + 1)
  const escolhidas = new Set<number>()
  for (const token of spec.split(",")) {
    const m = token.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/)
    if (!m) throw new ErroDeEntrada("Use páginas como 2, 5-8, 12.")
    const a = Number(m[1])
    const b = Number(m[2] ?? m[1])
    if (a < 1 || b < a || b > total)
      throw new ErroDeEntrada(`Intervalo inválido. O PDF tem ${total} páginas.`)
    for (let n = a; n <= b; n++) escolhidas.add(n)
  }
  return [...escolhidas].sort((x, y) => x - y)
}
