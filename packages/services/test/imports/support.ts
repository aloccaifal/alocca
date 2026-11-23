/**
 * Apoio dos testes da importação: planilhas XLSX e CSV montadas no teste.
 */
import { importacao as c } from "@aloca/contracts"
import ExcelJS from "exceljs"

import type { Contexto } from "../../src/context"
import { importar, previaDaImportacao } from "../../src/imports/imports"

export type Valor = string | number | Date | null

/** Os títulos da aba Dados, como na planilha modelo. */
export function titulos(cadastro: c.CadastroImportavel) {
  return c.COLUNAS_DA_PLANILHA[cadastro].map((col) => col.titulo + (col.obrigatoria ? " *" : ""))
}

/** Uma planilha XLSX com a aba Dados: os títulos do cadastro e as linhas dadas. */
export async function xlsx(cadastro: c.CadastroImportavel, linhas: Valor[][], opcoes: { titulos?: string[]; aba?: string } = {}) {
  const livro = new ExcelJS.Workbook()
  livro.addWorksheet("Instruções").addRow(["Como preencher"])
  const aba = livro.addWorksheet(opcoes.aba ?? "Dados")
  aba.addRow(opcoes.titulos ?? titulos(cadastro))
  for (const linha of linhas) aba.addRow(linha)
  return Buffer.from(await livro.xlsx.writeBuffer())
}

/** Um CSV em UTF-8 com BOM, separado por ponto e vírgula, como o Excel salva. */
export function csv(linhas: string[][], separador = ";") {
  const campo = (texto: string) => (/[";,\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto)
  return Buffer.from(`﻿${linhas.map((l) => l.map(campo).join(separador)).join("\r\n")}\r\n`, "utf-8")
}

/** O resultado de cada linha da prévia: a ação e a nota, ou o problema. */
export function resultados(previa: c.PreviaDaImportacao) {
  return previa.linhas.map((l) => [l.linha, l.acao ?? "problema", l.acao ? l.nota : l.problema])
}

/** Confere a planilha e grava todas as linhas que a prévia mostrou sem problema. */
export async function importarTudo(
  ctx: Contexto,
  cadastro: c.CadastroImportavel,
  arquivo: Buffer,
  semestreId?: number,
): Promise<{ previa: c.PreviaDaImportacao; resultado: c.ResultadoDaImportacao }> {
  const previa = await previaDaImportacao(ctx, { cadastro, arquivo, semestreId })
  const linhas = previa.linhas.filter((l) => l.acao).map((l) => l.linha)
  const resultado = await importar(ctx, { cadastro, arquivo, semestreId, assinatura: previa.assinatura, linhas })
  return { previa, resultado }
}
