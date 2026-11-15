export function saudacaoPorHora(hora: number): string {
  if (hora >= 5 && hora < 12) return "Bom dia"
  if (hora >= 12 && hora < 18) return "Boa tarde"
  return "Boa noite"
}

export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? ""
}

export function progressoPct(atual: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0
  const pct = Math.round((atual / total) * 100)
  return Math.min(100, Math.max(0, pct))
}

export function pluralMudancas(quantidade: number): string {
  return quantidade === 1 ? "1 mudança" : `${quantidade} mudanças`
}
