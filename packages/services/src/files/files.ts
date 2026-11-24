/**
 * Arquivos e documentos nos serviços (S11): o armazenamento e o PDF do
 * contexto, ou os do servidor.
 */
import { documentos as d } from "@aloca/contracts"
import { gotenberg } from "@aloca/documents"

import type { Contexto } from "../context"
import { type Armazenamento, armazenamentoPadrao } from "./storage"

export function arquivosDo(ctx: Contexto): Armazenamento {
  return ctx.arquivos ?? armazenamentoPadrao()
}

let conversorPadrao: ReturnType<typeof gotenberg> | undefined

/** O documento em PDF, pelo Gotenberg do contexto ou do servidor (A6). */
export async function pdfDe(ctx: Contexto, nome: string, html: string): Promise<d.ArquivoGerado> {
  const converter = ctx.pdf ?? (conversorPadrao ??= gotenberg())
  return { nome, tipo: d.TIPO_PDF, conteudo: await converter(html) }
}
