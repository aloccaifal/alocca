/**
 * Apoio dos testes de arquivos e documentos: um armazenamento em memória e um
 * conversor de PDF que devolve o próprio HTML, para conferir o documento sem
 * o Gotenberg (os testes com ele ficam em `test/gotenberg`).
 */
import type { Contexto } from "../src/context"
import type { Armazenamento } from "../src/files/storage"

export function armazenamentoEmMemoria(): Armazenamento & { arquivos: Map<string, Buffer> } {
  const arquivos = new Map<string, Buffer>()
  return {
    arquivos,
    async gravar(caminho, conteudo) {
      if (arquivos.has(caminho)) throw new Error(`Já existe: ${caminho}`)
      arquivos.set(caminho, Buffer.from(conteudo))
    },
    async ler(caminho) {
      return arquivos.get(caminho) ?? null
    },
    async apagar(caminho) {
      arquivos.delete(caminho)
    },
  }
}

/** Devolve o HTML como se fosse o PDF, e guarda o último. */
export function pdfComoHtml() {
  const gerados: string[] = []
  const converter = async (html: string) => {
    gerados.push(html)
    return Buffer.from(html, "utf8")
  }
  return Object.assign(converter, { gerados })
}

/** O contexto com os arquivos em memória e o PDF como HTML. */
export function comArquivos(ctx: Contexto, arquivos = armazenamentoEmMemoria()) {
  return { ...ctx, arquivos, pdf: pdfComoHtml() }
}

/** Um PDF mínimo, que passa pela conferência do tipo pelo conteúdo. */
export const PDF = Buffer.from("%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n", "latin1")
/** O começo de um PNG. */
export const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13])
