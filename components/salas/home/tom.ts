import type { Tom } from "@/components/salas/home-data"

/**
 * Cores por tom. Casam Δ0 com tokens que já existem no tema:
 * destructive-bg/warning-bg/accent para fundos, destructive/warning/primary
 * para traço e número.
 */
export const tomTile: Record<Tom, string> = {
  erro: "bg-destructive-bg text-destructive",
  alerta: "bg-warning-bg text-warning",
  ok: "bg-accent text-primary",
}

export const tomBorda: Record<Tom, string> = {
  erro: "border-destructive",
  alerta: "border-warning-solid",
  ok: "border-primary",
}

export const tomNumero: Record<Tom, string> = {
  erro: "text-destructive",
  alerta: "text-warning",
  ok: "text-primary",
}
