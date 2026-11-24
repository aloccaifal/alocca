const FORMATO = /^\d{4}-\d{2}-\d{2}$/

/** `aaaa-mm-dd` que existe no calendário: `2026-02-30` e `2026-13-01` têm o formato, mas não são dias. */
export function dataValida(texto: string | undefined): texto is string {
  if (!texto || !FORMATO.test(texto)) return false
  const instante = new Date(`${texto}T00:00:00Z`)
  return !Number.isNaN(instante.getTime()) && instante.toISOString().startsWith(texto)
}
