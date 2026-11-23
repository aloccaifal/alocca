/**
 * Leitura e geração das planilhas modelo (RF088, RF089; RNF009).
 *
 * Lê XLSX (com o ExcelJS, a biblioteca que a modelagem escolheu, A5) e CSV em
 * UTF-8, separado por ponto e vírgula ou vírgula. Fórmulas não são calculadas:
 * vale o último resultado gravado no arquivo. Nada do arquivo é executado.
 */
import { createHash } from "node:crypto"
import { inflateRawSync } from "node:zlib"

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

const QUEBRAS_DE_LINHA = new Set(["\n", "\r", " ", " "])

/**
 * Tira o que está entre parênteses numa passada só: do `(` até o primeiro `)`
 * depois dele, na mesma linha; o `(` sem fecho na linha fica, com o resto dela.
 * É o mesmo que a regex `\(.*?\)`, que não passa de uma linha para outra, sem o
 * custo quadrático dela com muitos `(` sem fecho.
 */
function semParenteses(texto: string) {
  let saida = ""
  let abertura = -1
  for (let i = 0; i < texto.length; i++) {
    const letra = texto[i]
    if (abertura >= 0) {
      if (letra === ")") abertura = -1
      else if (QUEBRAS_DE_LINHA.has(letra)) {
        saida += texto.slice(abertura, i + 1)
        abertura = -1
      }
    } else if (letra === "(") abertura = i
    else saida += letra
  }
  return abertura >= 0 ? saida + texto.slice(abertura) : saida
}

/** Título para comparar: sem acento, sem maiúsculas, sem o `*` e sem o que está entre parênteses. */
export function normalizarTitulo(texto: string) {
  return semParenteses(texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase())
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

/** Quanto o XLSX pode ocupar descompactado, somadas as partes. Uma planilha de 2.000 linhas fica bem abaixo. */
export const DESCOMPACTADO_MAXIMO = 32 * 1024 * 1024

const ilegivel = () => planilhaRecusada("Não foi possível ler a planilha. Confira se ela é XLSX ou CSV em UTF-8.")
const grandeDemais = () => planilhaRecusada("A planilha fica grande demais ao abrir: divida em partes.")

/**
 * Confere, antes do ExcelJS, quanto o XLSX ocupa descompactado. O limite de
 * 2 MB vale para o arquivo compactado; um zip pequeno pode abrir em gigabytes e
 * o ExcelJS abre tudo na memória. Cada parte é descompactada com teto
 * (`maxOutputLength`), e a soma não passa de `DESCOMPACTADO_MAXIMO`.
 */
export function conferirZip(bytes: Uint8Array) {
  const dados = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // O fim do diretório central fica nos últimos 22 bytes, mais o comentário do zip (até 64 KB).
  let fim = -1
  for (let i = dados.length - 22; i >= Math.max(0, dados.length - 22 - 0xffff); i--) {
    if (dados.readUInt32LE(i) === 0x06054b50) {
      fim = i
      break
    }
  }
  if (fim < 0) throw ilegivel()
  // A planilha de um volume só tem zero nos dois números de disco. Com 0xffff num deles, o
  // JSZip do ExcelJS passaria ao modo zip64 e leria outro diretório, que não este.
  if (dados.readUInt16LE(fim + 4) !== 0 || dados.readUInt16LE(fim + 6) !== 0) throw ilegivel()
  const declaradas = dados.readUInt16LE(fim + 10)
  const tamanhoDoDiretorio = dados.readUInt32LE(fim + 12)
  const inicioDoDiretorio = dados.readUInt32LE(fim + 16)
  // No formato zip64 de arquivos enormes, ou dividido em volumes: não é uma planilha que se importa.
  if (declaradas === 0xffff || tamanhoDoDiretorio === 0xffffffff || inicioDoDiretorio === 0xffffffff) throw grandeDemais()
  if (dados.readUInt16LE(fim + 8) !== declaradas) throw ilegivel()
  // O diretório central termina onde começa o fim do zip.
  if (inicioDoDiretorio + tamanhoDoDiretorio !== fim) throw ilegivel()
  let posicao = inicioDoDiretorio
  let lidas = 0
  let total = 0
  // As partes vêm pela assinatura, como o JSZip do ExcelJS as lê, e não pela contagem
  // declarada: toda parte que ele abriria entra no teto.
  while (posicao + 4 <= fim && dados.readUInt32LE(posicao) === 0x02014b50) {
    if (posicao + 46 > fim) throw ilegivel()
    const metodo = dados.readUInt16LE(posicao + 10)
    const compactado = dados.readUInt32LE(posicao + 20)
    const local = dados.readUInt32LE(posicao + 42)
    // Com senha, ou no formato zip64 de arquivos enormes: não é uma planilha que se importa.
    if (dados.readUInt16LE(posicao + 8) & 1) throw ilegivel()
    if (compactado === 0xffffffff || local === 0xffffffff) throw grandeDemais()
    if (local + 30 > dados.length || dados.readUInt32LE(local) !== 0x04034b50) throw ilegivel()
    const inicio = local + 30 + dados.readUInt16LE(local + 26) + dados.readUInt16LE(local + 28)
    const conteudo = dados.subarray(inicio, inicio + compactado)
    if (conteudo.length < compactado) throw ilegivel()
    if (metodo === 0) total += compactado
    else if (metodo === 8) {
      try {
        total += inflateRawSync(conteudo, { maxOutputLength: Math.max(1, DESCOMPACTADO_MAXIMO - total) }).length
      } catch (erro) {
        throw erro instanceof RangeError ? grandeDemais() : ilegivel()
      }
    } else throw ilegivel()
    if (total > DESCOMPACTADO_MAXIMO) throw grandeDemais()
    posicao += 46 + dados.readUInt16LE(posicao + 28) + dados.readUInt16LE(posicao + 30) + dados.readUInt16LE(posicao + 32)
    lidas++
  }
  // A contagem declarada e o fim do diretório batem com as partes lidas.
  if (posicao !== fim || lidas !== declaradas) throw ilegivel()
}

/** As linhas de uma planilha XLSX: a aba Dados ou, sem ela, a primeira. */
async function linhasDoXlsx(bytes: Uint8Array): Promise<LinhaBruta[]> {
  conferirZip(bytes)
  const livro = new ExcelJS.Workbook()
  try {
    // Uma cópia em ArrayBuffer, como o ExcelJS declara receber.
    await livro.xlsx.load(new Uint8Array(bytes).buffer)
  } catch {
    throw ilegivel()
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

/**
 * O separador do CSV pela linha dos títulos: o ponto e vírgula, se aparecer ao
 * menos tanto quanto a vírgula. Só contam os que ficam fora das aspas.
 */
function separadorDoCsv(texto: string) {
  let pontoEVirgula = 0
  let virgula = 0
  let entreAspas = false
  for (const letra of texto) {
    if (letra === '"') entreAspas = !entreAspas
    else if (!entreAspas) {
      if (letra === "\n" || letra === "\r") break
      if (letra === ";") pontoEVirgula++
      else if (letra === ",") virgula++
    }
  }
  return pontoEVirgula >= virgula ? ";" : ","
}

/** Os registros de um CSV (RFC 4180), com aspas e quebras de linha dentro delas. */
export function registrosDoCsv(texto: string): string[][] {
  const separador = separadorDoCsv(texto)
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

/**
 * Uma cópia dos bytes do arquivo enviado, seja `File` ou `Buffer`: a leitura e
 * a assinatura saem da mesma cópia, que ninguém mais altera.
 */
export async function bytesDoArquivo(arquivo: File | Uint8Array): Promise<Uint8Array> {
  return arquivo instanceof Uint8Array ? new Uint8Array(arquivo) : new Uint8Array(await arquivo.arrayBuffer())
}

/**
 * A assinatura da prévia: a planilha, o cadastro e o semestre que a pessoa
 * conferiu. Liga a gravação a eles (RN43).
 */
export function assinaturaDe(bytes: Uint8Array, conferida: { cadastro: string; semestreId?: number }) {
  return createHash("sha256").update(`${conferida.cadastro}|${conferida.semestreId ?? ""}|`).update(bytes).digest("hex")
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
