/*
 * Ordenação da tabela de usuários. A regra é a mesma das outras tabelas: um
 * clique ordena crescente, outro decrecente, o terceiro devolve a ordem natural.
 */

export type Coluna = "nome" | "login" | "ramal" | "papeis" | "situacao"

export type Ordem = { coluna: Coluna; direcao: "asc" | "desc" }

export function proximaOrdem(ordem: Ordem | null, coluna: Coluna): Ordem | null {
  if (!ordem || ordem.coluna !== coluna) return { coluna, direcao: "asc" }
  if (ordem.direcao === "asc") return { coluna, direcao: "desc" }
  return null
}

const colador = new Intl.Collator("pt-BR", { numeric: true })

/** Comparar texto de coluna com acento e número como o português lê. */
export function compararTexto(a: string, b: string): number {
  return colador.compare(a, b)
}
