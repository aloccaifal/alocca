/**
 * Leitura e geração das planilhas modelo (RF088, RF089; RNF009).
 *
 * Lê XLSX (com o ExcelJS, a biblioteca que a modelagem escolheu, A5) e CSV em
 * UTF-8, separado por ponto e vírgula ou vírgula. Fórmulas não são calculadas:
 * vale o último resultado gravado no arquivo. Nada do arquivo é executado.
 */
import { createHash } from "node:crypto"

import { importacao as c } from "@aloca/contracts"
import ExcelJS from "exceljs"

import { EntradaInvalida } from "../errors"

/** O valor de uma célula, já sem fórmula, texto rico nem link. */
export type Celula = string | number | boolean | Date | null

/** Uma linha de dados da planilha, pela chave de cada coluna. */
export interface LinhaLida {
  /** O número da linha na planilha: a 1 é a dos títulos. */
  linha: number
  valores: Record<string, Celula>
}

/** O arquivo não serve: a mensagem vai para o campo do arquivo no formulário. */
function planilhaRecusada(mensagem: string) {
  return new EntradaInvalida({ arquivo: [mensagem] }, mensagem)
}

/** Título para comparar: sem acento, sem maiúsculas, sem o `*` e sem o que está entre parênteses. */
export function normalizarTitulo(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/\*/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

/** Data `aaaa-mm-dd` pelas partes em UTC, como o ExcelJS lê as datas. */
function dataUtc(data: Date) {
  return data.toISOString().slice(0, 10)
}

/** O texto da célula, como a prévia mostra. A data sai como dd/mm/aaaa. */
export function textoDaCelula(valor: Celula): string {
  if (valor === null) return ""
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? "" : dataUtc(valor).split("-").reverse().join("/")
  return String(valor).trim()
}

function valorDoExcel(valor: ExcelJS.CellValue): Celula {
  if (valor === null || valor === undefined) return null
  if (typeof valor === "string" || typeof valor === "number" || typeof valor === "boolean" || valor instanceof Date) return valor
  if ("richText" in valor) return valor.richText.map((parte) => parte.text).join("")
  if ("hyperlink" in valor) return valor.text
  if ("formula" in valor || "sharedFormula" in valor) return valorDoExcel(valor.result ?? null)
  return null
}

/** Uma linha da planilha como veio, com o número dela. */
interface LinhaBruta {
  numero: number
  celulas: Celula[]
}

const muitasLinhas = () => planilhaRecusada(`A planilha passa de ${c.LINHAS_POR_PLANILHA} linhas: divida em partes.`)

/** As linhas de uma planilha XLSX: a aba Dados ou, sem ela, a primeira. */
async function linhasDoXlsx(bytes: Uint8Array): Promise<LinhaBruta[]> {
  const livro = new ExcelJS.Workbook()
  try {
    // Uma cópia em ArrayBuffer, como o ExcelJS declara receber.
    await livro.xlsx.load(new Uint8Array(bytes).buffer)
  } catch {
    throw planilhaRecusada("Não foi possível ler a planilha. Confira se ela é XLSX ou CSV em UTF-8.")
  }
  const aba = livro.worksheets.find((a) => normalizarTitulo(a.name) === "dados") ?? livro.worksheets[0]
  if (!aba) throw planilhaRecusada("A planilha não tem abas.")
  if (aba.actualRowCount > c.LINHAS_POR_PLANILHA + 1) throw muitasLinhas()
  const linhas: LinhaBruta[] = []
  aba.eachRow((row, numero) => {
    const celulas: Celula[] = []
    row.eachCell({ includeEmpty: true }, (cell, coluna) => {
      celulas[coluna - 1] = valorDoExcel(cell.value)
    })
    linhas.push({ numero, celulas: Array.from(celulas, (valor) => valor ?? null) })
  })
  return linhas
}

/** Os registros de um CSV (RFC 4180), com aspas e quebras de linha dentro delas. */
export function registrosDoCsv(texto: string): string[][] {
  const primeira = texto.split(/\r?\n/, 1)[0]
  const separador = primeira.split(";").length >= primeira.split(",").length ? ";" : ","
  const registros: string[][] = []
  let registro: string[] = []
  let campo = ""
  let entreAspas = false
  for (let i = 0; i < texto.length; i++) {
    const letra = texto[i]
    if (entreAspas) {
      if (letra === '"' && texto[i + 1] === '"') {
        campo += '"'
        i++
      } else if (letra === '"') entreAspas = false
      else campo += letra
    } else if (letra === '"' && campo === "") entreAspas = true
    else if (letra === separador) {
      registro.push(campo)
      campo = ""
    } else if (letra === "\n" || letra === "\r") {
      if (letra === "\r" && texto[i + 1] === "\n") i++
      registro.push(campo)
      registros.push(registro)
      registro = []
      campo = ""
    } else campo += letra
  }
  if (campo !== "" || registro.length) {
    registro.push(campo)
    registros.push(registro)
  }
  return registros
}

function linhasDoCsv(bytes: Uint8Array): LinhaBruta[] {
  let texto: string
  try {
    texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    throw planilhaRecusada("Salve o CSV em UTF-8, para os acentos chegarem certos.")
  }
  if (texto.includes("\u0000")) throw planilhaRecusada("Envie uma planilha XLSX ou CSV.")
  const registros = registrosDoCsv(texto.replace(/^\uFEFF/, ""))
  if (registros.length > c.LINHAS_POR_PLANILHA + 1) throw muitasLinhas()
  return registros.map((celulas, i) => ({ numero: i + 1, celulas }))
}

const ZIP = [0x50, 0x4b, 0x03, 0x04]
const XLS_ANTIGO = [0xd0, 0xcf, 0x11, 0xe0]
const comeca = (bytes: Uint8Array, assinatura: number[]) => assinatura.every((b, i) => bytes[i] === b)

/** Os bytes do arquivo enviado, seja `File` ou `Buffer`. */
export async function bytesDoArquivo(arquivo: File | Uint8Array): Promise<Uint8Array> {
  return arquivo instanceof Uint8Array ? arquivo : new Uint8Array(await arquivo.arrayBuffer())
}

/** A assinatura da planilha: liga a gravação à prévia que a pessoa conferiu. */
export function assinaturaDe(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex")
}

/**
 * Lê a aba Dados pelas colunas do cadastro. O formato vem do conteúdo, não do
 * nome: XLSX começa como um arquivo zip; o resto é lido como CSV. Linhas
 * vazias ficam de fora; colunas desconhecidas são ignoradas.
 */
export async function lerPlanilha(bytes: Uint8Array, colunas: readonly c.ColunaDaPlanilha[]): Promise<LinhaLida[]> {
  if (comeca(bytes, XLS_ANTIGO)) throw planilhaRecusada("Salve a planilha como XLSX ou CSV: o formato XLS antigo não é aceito.")
  const linhas = comeca(bytes, ZIP) ? await linhasDoXlsx(bytes) : linhasDoCsv(bytes)
  const titulos = linhas.find((l) => l.numero === 1)?.celulas
  if (!titulos?.some((t) => textoDaCelula(t) !== "")) throw planilhaRecusada("A linha 1 da aba Dados precisa ter os títulos das colunas.")

  const posicoes = titulos.map((t) => normalizarTitulo(textoDaCelula(t)))
  const posicao = new Map(colunas.map((col) => [col.chave, posicoes.indexOf(normalizarTitulo(col.titulo))]))
  const faltam = colunas.filter((col) => col.obrigatoria && posicao.get(col.chave) === -1).map((col) => col.titulo)
  if (faltam.length) {
    throw planilhaRecusada(
      `A planilha não tem ${faltam.length > 1 ? "as colunas" : "a coluna"} ${faltam.join(", ")}. Use a planilha modelo, sem mudar os títulos da linha 1.`,
    )
  }

  const lidas: LinhaLida[] = []
  for (const { numero, celulas } of linhas) {
    if (numero === 1) continue
    const valores: Record<string, Celula> = {}
    for (const col of colunas) {
      const p = posicao.get(col.chave)!
      const valor = p === -1 ? null : (celulas[p] ?? null)
      valores[col.chave] = typeof valor === "string" ? valor.trim() : valor
    }
    if (Object.values(valores).some((v) => textoDaCelula(v) !== "")) lidas.push({ linha: numero, valores })
  }
  if (lidas.length === 0) throw planilhaRecusada("A planilha não tem linhas preenchidas abaixo dos títulos.")
  return lidas
}

/**
 * A planilha modelo: a aba Instruções, com o que preencher em cada coluna, e
 * a aba Dados, com os títulos e uma linha de exemplo (RF088).
 */
export async function gerarModelo(modelo: {
  titulo: string
  arquivo: string
  instrucoes: string[]
  chave: string | null
  colunas: readonly c.ColunaDaPlanilha[]
}): Promise<c.ArquivoGerado> {
  const livro = new ExcelJS.Workbook()
  livro.creator = "Sistema de Salas do D.A.A"

  const instrucoes = livro.addWorksheet("Instruções")
  instrucoes.columns = [{ width: 34 }, { width: 12 }, { width: 80 }, { width: 26 }]
  instrucoes.addRow([`Importação de ${modelo.titulo.toLocaleLowerCase("pt-BR")}`]).font = { bold: true, size: 14 }
  instrucoes.addRow([])
  instrucoes.addRow(["Como preencher"]).font = { bold: true }
  for (const texto of [
    ...modelo.instrucoes,
    "Preencha a aba Dados a partir da linha 2, uma linha por registro. A linha 2 traz um exemplo: troque pelos seus dados ou apague.",
    "Não mude os títulos da linha 1. As colunas marcadas com * são obrigatórias.",
    ...(modelo.chave ? [`Uma linha com ${modelo.chave} que já existe no sistema atualiza o registro, sem duplicar.`] : []),
    "Salve em XLSX ou em CSV (UTF-8). Nada é gravado antes da conferência e da confirmação no sistema.",
  ]) {
    instrucoes.addRow([texto])
  }
  instrucoes.addRow([])
  instrucoes.addRow(["Coluna", "Obrigatória", "Como preencher", "Exemplo"]).font = { bold: true }
  for (const col of modelo.colunas) {
    instrucoes.addRow([col.titulo + (col.obrigatoria ? " *" : ""), col.obrigatoria ? "Sim" : "Não", col.instrucao, col.exemplo])
  }

  const dados = livro.addWorksheet("Dados")
  dados.columns = modelo.colunas.map((col) => ({ width: Math.max(16, col.titulo.length + 4) }))
  dados.addRow(modelo.colunas.map((col) => col.titulo + (col.obrigatoria ? " *" : ""))).font = { bold: true }
  // Texto, para o Excel não trocar o exemplo (a data, o ramal) de formato.
  const exemplo = dados.addRow(modelo.colunas.map((col) => col.exemplo))
  exemplo.eachCell((cell) => {
    cell.numFmt = "@"
  })

  return { nome: modelo.arquivo, tipo: c.TIPO_XLSX, conteudo: Buffer.from(await livro.xlsx.writeBuffer()) }
}
