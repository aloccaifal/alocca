export type Coluna = "nome" | "login" | "ramal" | "papeis" | "situacao"

export type Ordem = { coluna: Coluna; direcao: "asc" | "desc" }

export function proximaOrdem(ordem: Ordem | null, coluna: Coluna): Ordem | null {
  if (!ordem || ordem.coluna !== coluna) return { coluna, direcao: "asc" }
  if (ordem.direcao === "asc") return { coluna, direcao: "desc" }
  return null
}

const colador = new Intl.Collator("pt-BR", { numeric: true })

export function compararTexto(a: string, b: string): number {
  return colador.compare(a, b)
}
