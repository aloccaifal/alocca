const diaNoCampus = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Maceio", dateStyle: "short" })

/**
 * A data como a tela mostra, "28/11/2026". Aceita a data do banco ("2026-11-28") e o instante em ISO
 * ("2026-11-28T18:12:01.691Z"), que vira o dia no fuso do campus (A11). O que não é data volta como veio.
 */
export function dataNoCampus(valor: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor.split("-").reverse().join("/")
  if (!/^\d{4}-\d{2}-\d{2}T/.test(valor)) return valor
  const instante = new Date(valor)
  return Number.isNaN(instante.getTime()) ? valor : diaNoCampus.format(instante)
}
