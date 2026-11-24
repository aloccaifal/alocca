/**
 * Rótulos e nomes de arquivo comuns aos documentos.
 */

/** "Térreo" ou "1º andar" (o andar 0 é o térreo). */
export function rotuloDoAndar(andar: number) {
  return andar === 0 ? "Térreo" : `${andar}º andar`
}

/** `aaaa-mm-dd` como `dd/mm/aaaa`. */
export function emBr(data: string) {
  const [ano, mes, dia] = data.split("-")
  return `${dia}/${mes}/${ano}`
}

/** O nome do dia na grade da placa. 1 é segunda. */
export const DIA_DA_PLACA: Readonly<Record<number, string>> = {
  1: "Segunda",
  2: "Terça",
  3: "Quarta",
  4: "Quinta",
  5: "Sexta",
  6: "Sábado",
}

/** Parte de um nome de arquivo: sem acento, minúsculas e `_` no lugar do resto. */
export function parteDoNome(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, "_")
    .replace(/^_+|_+$/g, "")
}

/** Junta as partes de um nome de arquivo, sem as vazias. */
export function nomeDoArquivo(partes: (string | null | undefined)[], extensao: string) {
  return `${partes.filter(Boolean).map((p) => parteDoNome(p!)).join("_")}.${extensao}`
}
