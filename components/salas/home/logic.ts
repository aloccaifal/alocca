/**
 * Lógica pura da tela Início, separada dos componentes para poder ser testada
 * sem React nem relógio.
 */

/**
 * Saudação pela hora local. Madrugada (0h–4h59) é "Boa noite": quem está
 * acordado a essa hora não está tendo "bom dia".
 */
export function saudacaoPorHora(hora: number): string {
  if (hora >= 5 && hora < 12) return "Bom dia"
  if (hora >= 12 && hora < 18) return "Boa tarde"
  return "Boa noite"
}

/** "Paulo Henrique Lima" → "Paulo". */
export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? ""
}

/**
 * Porcentagem da barra de progresso, sempre entre 0 e 100.
 * Total zero devolve 0 em vez de NaN — "0 de 0" é um estado real antes de
 * qualquer cadastro, e NaN vazaria para o style da barra.
 */
export function progressoPct(atual: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0
  const pct = Math.round((atual / total) * 100)
  return Math.min(100, Math.max(0, pct))
}

/** "1 mudança" / "4 mudanças" — o número vem de dados, então o texto também. */
export function pluralMudancas(quantidade: number): string {
  return quantidade === 1 ? "1 mudança" : `${quantidade} mudanças`
}
