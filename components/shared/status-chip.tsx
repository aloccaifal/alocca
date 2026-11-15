import type { ReactNode } from "react"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"

export type Tom = "critico" | "atencao" | "info" | "ok" | "neutro"

const tons: Record<Tom, string> = {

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
        "rounded-md px-2 py-0.5 text-xs font-medium",
        tons[tom],
        className,
      )}
    >
      {children}
    </Badge>
  )
}
