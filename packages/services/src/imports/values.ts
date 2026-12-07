/**
 * Leitura dos valores das células: texto, opções da coluna, quantidades e datas.
 */
import { problema } from "./engine"
import { type Celula, normalizarTitulo, textoDaCelula } from "./spreadsheet"

/** O texto da célula, sem espaços nas pontas. */
export const texto = textoDaCelula

/**
 * Uma das opções da coluna, sem diferença de acento nem de maiúsculas, como
 * "Laboratório" ou "laboratorio". A célula vazia vale o padrão, quando há.
 */
export function opcao<T>(
  valor: Celula,
  opcoes: Readonly<Record<string, T>>,
  padrao: NoInfer<T> | undefined,
  recusa: (texto: string) => string,
): T {
  const escrito = textoDaCelula(valor)
  if (!escrito && padrao !== undefined) return padrao
  const chave = normalizarTitulo(escrito)
  // Só as opções da coluna: "constructor" ou "__proto__" não são opções.
  if (!Object.hasOwn(opcoes, chave)) problema(recusa(escrito))
  return opcoes[chave]
}

/** O maior número que o banco guarda numa coluna `integer`. */
const INTEIRO_MAXIMO = 2_147_483_647

/**
 * Uma quantidade, como o total presente de um item: número inteiro, 0 ou mais.
 * Aceita o número do Excel e o texto só com algarismos. A célula vazia vale `null`.
 */
export function quantidade(valor: Celula, coluna: string): number | null {
  const escrito = textoDaCelula(valor)
  if (!escrito) return null
  const numero = typeof valor === "number" ? valor : /^\d+$/.test(escrito) ? Number(escrito) : Number.NaN
  if (!Number.isInteger(numero) || numero < 0 || numero > INTEIRO_MAXIMO) {
    problema(`${coluna} inválido: ${escrito} (use um número inteiro, 0 ou mais)`)
  }
  return numero
}

const DIA_DO_EXCEL_ZERO = Date.UTC(1899, 11, 30)

/**
 * A data da célula como `aaaa-mm-dd`, ou `null` se não for uma data que
 * existe. Aceita a data do Excel, dd/mm/aaaa e aaaa-mm-dd.
 */
export function dataDaCelula(valor: Celula): string | null {
  let iso: string | null = null
  if (valor instanceof Date) iso = Number.isNaN(valor.getTime()) ? null : valor.toISOString().slice(0, 10)
  else if (typeof valor === "number") {
    // Um número de data enorme dá uma data inválida, e `toISOString` lançaria erro: confere antes.
    const instante = Number.isInteger(valor) && valor > 0 ? new Date(DIA_DO_EXCEL_ZERO + valor * 86_400_000) : null
    iso = instante && !Number.isNaN(instante.getTime()) ? instante.toISOString().slice(0, 10) : null
  }
  else {
    const escrito = textoDaCelula(valor)
    const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(escrito)
    if (br) iso = `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`
    else if (/^\d{4}-\d{2}-\d{2}$/.test(escrito)) iso = escrito
  }
  if (!iso) return null
  const instante = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(instante.getTime()) && instante.toISOString().startsWith(iso) ? iso : null
}

/** A data `aaaa-mm-dd` como a tela mostra: dd/mm/aaaa. */
export const dataNaTela = (iso: string) => iso.split("-").reverse().join("/")
