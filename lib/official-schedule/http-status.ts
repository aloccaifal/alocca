/**
 * Código HTTP de um erro do serviço, pela tabela de `packages/services/src/errors.ts`. Lê o `tipo` em
 * vez de importar as classes: o pacote dos serviços é `server-only` e este arquivo é testado fora do
 * Next.
 */
const STATUS: Record<string, number> = {
  sem_permissao: 403,
  nao_encontrado: 404,
  entrada_invalida: 400,
  conflito: 409,
  regra: 422,
}

export function statusDoErro(e: unknown): number {
  const tipo = typeof e === "object" && e !== null && "tipo" in e ? String((e as { tipo: unknown }).tipo) : ""
  return STATUS[tipo] ?? 500
}
