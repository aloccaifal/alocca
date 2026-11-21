import { createHash } from "node:crypto"

export const LIMITE_BYTES = 8 * 1024 * 1024
/** Quem manda cabeçalho e um byte por vez não pode ficar segurando um handler aberto. */
export const PRAZO_LEITURA_MS = 30_000

/**
 * Problema com o que a pessoa enviou, explicável a ela. Qualquer outra exceção é interna:
 * vai para o log, não para a tela.
 */
export class ErroDeEntrada extends Error {}

export function hePdf(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false
  return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-"
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  return createHash("sha256").update(bytes).digest("hex")
}

/**
 * Espera `promessa` até `ms`. Sem isso, um cliente que envia o corpo devagar segura um handler
 * do servidor pelo tempo que quiser.
 */
async function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T> {
  let temporizador: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promessa,
      new Promise<never>((_, rejeita) => {
        temporizador = setTimeout(() => rejeita(new ErroDeEntrada("Tempo esgotado ao receber o PDF.")), ms)
      }),
    ])
  } finally {
    clearTimeout(temporizador)
  }
}

export async function lerCorpo(requisicao: Request): Promise<Uint8Array> {
  const stream = requisicao.body
  if (!stream) throw new ErroDeEntrada("Envie o PDF no corpo da requisição.")
  const leitor = stream.getReader()
  const pedacos: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await comPrazo(leitor.read(), PRAZO_LEITURA_MS)
    if (done) break
    total += value.byteLength
    if (total > LIMITE_BYTES) {
      // Interrompe o corpo em vez de só parar de ler: senão o runtime segue entregando bytes.
      await leitor.cancel().catch(() => {})
      throw new ErroDeEntrada("PDF acima de 8 MB.")
    }
    pedacos.push(value)
  }
  const bytes = new Uint8Array(total)
  let deslocado = 0
  for (const p of pedacos) {
    bytes.set(p, deslocado)
    deslocado += p.byteLength
  }
  return bytes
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
