import type { ReactNode } from "react"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"

/**
 * Selo de situação — o mesmo em toda tela: sala, turma, pendência. O tom diz o
 * que a coisa significa, não como ela se parece: `critico` é o que impede
 * divulgar o mapa, `ok` é o que já resolveu.
 */
export type Tom = "critico" | "atencao" | "info" | "ok" | "neutro"

const tons: Record<Tom, string> = {
  // Sem sala e acima da capacidade são o vermelho sólido: são os casos que
  // bloqueiam o mapa. Os outros três ficam suaves, com a borda do tom.
  critico: "bg-destructive text-white",
  atencao: "border-warning-border bg-warning-bg text-warning",
  info: "border-info-border bg-info-bg text-info",
  ok: "border-success-border bg-success-bg text-success",
  neutro: "border-transparent bg-secondary text-secondary-foreground",
}

export function StatusChip({
  tom = "neutro",
  className,
  children,
}: {
  tom?: Tom
  className?: string
  children: ReactNode
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-lg px-2 py-0.5 text-xs font-medium",
        tons[tom],
        className,
      )}
    >
      {children}
    </Badge>
  )
}
