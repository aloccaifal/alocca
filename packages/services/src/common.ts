/**
 * Peças comuns aos serviços de todas as áreas.
 */
import { FUSO } from "@aloca/database"

/** Hoje no fuso do campus, como `aaaa-mm-dd` (A11). */
export function hoje(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(agora)
}

/** Soma dias a uma data `aaaa-mm-dd`, sem passar por fuso. */
export function somarDias(data: string, dias: number): string {
  const instante = new Date(`${data}T00:00:00Z`)
  instante.setUTCDate(instante.getUTCDate() + dias)
  return instante.toISOString().slice(0, 10)
}

/** Nome para comparar: sem acento, sem diferença de maiúsculas e com um espaço só entre as palavras. */
export function chaveDoNome(nome: string) {
  return nome
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
}

/** Ordena por nome, sem diferença de acento nem de maiúsculas. */
export function porNome<T>(nome: (item: T) => string) {
  return (a: T, b: T) => chaveDoNome(nome(a)).localeCompare(chaveDoNome(nome(b)))
}

/** Momento do banco em ISO 8601, ou `null`. */
export function emIso(momento: Date | string | null): string | null {
  if (momento === null) return null
  return momento instanceof Date ? momento.toISOString() : new Date(momento).toISOString()
}
