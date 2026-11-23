import { GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs"

import { InputError, isPdf, BYTES_LIMIT, sha256Hex } from "../official-schedule/file"
import { type ExtractionOptions, extractDocument } from "../official-schedule/extractor"
import type { DocumentExtraction } from "./model"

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

export type ReadResult = DocumentExtraction & {
  arquivo: { nome: string; bytes: number; sha256: string }
}

/**
 * Lê o PDF que a pessoa escolheu, nesta máquina. O arquivo não é enviado a servidor nenhum: só
 * a grade já convertida segue para as stores da aplicação.
 */
export async function readLocalPdf(
  file: File,
  pages = "todas",
  options?: ExtractionOptions,
): Promise<ReadResult> {
  const looksLikePdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name)
  if (!looksLikePdf) throw new InputError("Selecione um PDF.")
  if (file.size > BYTES_LIMIT)
    throw new InputError(`PDF acima de ${Math.round(BYTES_LIMIT / 1024 / 1024)} MB.`)

  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!isPdf(bytes)) throw new InputError("O arquivo não é um PDF.")

  // O pdfjs transfere o ArrayBuffer para o worker: depois de extrair, `bytes` lê zero.
  // Hash e tamanho precisam ser calculados antes.
  const reference = {
    nome: file.name,
    bytes: bytes.length,
    sha256: await sha256Hex(bytes),
  }
  const extraction = await extractDocument(bytes, pages, options)
  return { ...extraction, arquivo: reference }
}
