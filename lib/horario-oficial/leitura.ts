import { GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs"

import { ErroDeEntrada, hePdf, LIMITE_BYTES, sha256Hex } from "./arquivo"
import { type OpcoesExtracao, extrairDocumento } from "./extrator"
import type { ExtracaoDocumento } from "./modelo"

/**
 * O pdfjs precisa do worker. No navegador ele é um Web Worker de verdade — por isso a extração
 * não congela a interface, ao contrário do que acontecia no servidor, onde o Node não expõe
 * `Worker` global e o pdfjs caía no fake worker, na thread que atende todo mundo. O caminho
 * relativo faz o bundler emitir o arquivo como asset.
 */
if (!GlobalWorkerOptions.workerSrc) {
  GlobalWorkerOptions.workerSrc = new URL(
    "../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).href
}

export type ResultadoLeitura = ExtracaoDocumento & {
  arquivo: { nome: string; bytes: number; sha256: string }
}

/**
 * Lê o PDF que a pessoa escolheu, nesta máquina. O arquivo não é enviado a servidor nenhum: só
 * a grade já convertida segue para as stores da aplicação.
 */
export async function lerPdfLocal(
  arquivo: File,
  paginas = "todas",
  opcoes?: OpcoesExtracao,
): Promise<ResultadoLeitura> {
  const parecePdf = arquivo.type === "application/pdf" || /\.pdf$/i.test(arquivo.name)
  if (!parecePdf) throw new ErroDeEntrada("Selecione um PDF.")
  if (arquivo.size > LIMITE_BYTES)
    throw new ErroDeEntrada(`PDF acima de ${Math.round(LIMITE_BYTES / 1024 / 1024)} MB.`)

  const bytes = new Uint8Array(await arquivo.arrayBuffer())
  if (!hePdf(bytes)) throw new ErroDeEntrada("O arquivo não é um PDF.")

  // O pdfjs transfere o ArrayBuffer para o worker: depois de extrair, `bytes` lê zero.
  // Hash e tamanho precisam ser calculados antes.
  const referencia = {
    nome: arquivo.name,
    bytes: bytes.length,
    sha256: await sha256Hex(bytes),
  }
  const extracao = await extrairDocumento(bytes, paginas, opcoes)
  return { ...extracao, arquivo: referencia }
}
