/**
 * A conversão do HTML em PDF pelo Gotenberg (A6): um serviço pronto com o
 * Chromium, num contêiner à parte (`docker-compose.yml`). A aplicação envia o
 * HTML e recebe o PDF por HTTP, na rede interna.
 *
 * O tamanho do papel e as margens vêm do `@page` do próprio documento.
 */

/** Converte o HTML de um documento em PDF. */
export type ConversorDePdf = (html: string) => Promise<Buffer>

/** O endereço de desenvolvimento (`pnpm pdf:subir`). Na implantação, vem de `GOTENBERG_URL`. */
export const GOTENBERG_PADRAO = "http://localhost:3001"

/** O endereço do Gotenberg: `GOTENBERG_URL`, ou o de desenvolvimento. */
export function urlDoGotenberg() {
  return process.env.GOTENBERG_URL || GOTENBERG_PADRAO
}

/** O PDF não saiu: o Gotenberg está fora do ar, demorou ou recusou o documento. */
export class FalhaNoPdf extends Error {
  constructor(mensagem: string, opcoes: { cause?: unknown } = {}) {
    super(mensagem, opcoes)
    this.name = "FalhaNoPdf"
  }
}

const FORA_DO_AR = "O gerador de PDF não respondeu. Tente de novo em instantes; se continuar, avise o suporte."

/** Um conversor que usa o Gotenberg do endereço dado. */
export function gotenberg(opcoes: { url?: string; tempoLimite?: number } = {}): ConversorDePdf {
  const tempoLimite = opcoes.tempoLimite ?? 30_000
  return async (documento) => {
    const url = `${(opcoes.url ?? urlDoGotenberg()).replace(/\/+$/, "")}/forms/chromium/convert/html`
    const formulario = new FormData()
    formulario.append("files", new Blob([documento], { type: "text/html" }), "index.html")
    formulario.append("preferCssPageSize", "true")
    formulario.append("printBackground", "true")
    for (const lado of ["marginTop", "marginBottom", "marginLeft", "marginRight"]) formulario.append(lado, "0")

    let resposta: Response
    try {
      resposta = await fetch(url, { method: "POST", body: formulario, signal: AbortSignal.timeout(tempoLimite) })
    } catch (erro) {
      throw new FalhaNoPdf(FORA_DO_AR, { cause: erro })
    }
    if (!resposta.ok) {
      const detalhe = await resposta.text().catch(() => "")
      throw new FalhaNoPdf(FORA_DO_AR, { cause: new Error(`Gotenberg respondeu ${resposta.status}: ${detalhe.slice(0, 300)}`) })
    }
    // O corpo pode falhar depois dos cabeçalhos (conexão cortada no meio do PDF).
    try {
      return Buffer.from(await resposta.arrayBuffer())
    } catch (erro) {
      throw new FalhaNoPdf(FORA_DO_AR, { cause: erro })
    }
  }
}

/** O Gotenberg está de pé: para pular os testes que dependem dele. */
export async function gotenbergDisponivel(url = urlDoGotenberg(), tempoLimite = 2_000) {
  try {
    const resposta = await fetch(`${url.replace(/\/+$/, "")}/health`, { signal: AbortSignal.timeout(tempoLimite) })
    return resposta.ok
  } catch {
    return false
  }
}
