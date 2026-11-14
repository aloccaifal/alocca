/**
 * Valor neutro dos filtros: "todas as opções", o estado em que o filtro não
 * filtra. Fica fora de qualquer tela porque o mesmo sentinela serve a curso,
 * turno e situação — dois `const TODAS` com o mesmo literal é o tipo de
 * acoplamento implícito que quebra quando alguém muda um dos dois.
 */
export const TODAS = "todas" as const

export type FiltroNeutro = typeof TODAS
