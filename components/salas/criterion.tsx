import type { ReactNode } from "react"
import { AlertTriangle, Check } from "lucide-react"
import { cn } from "cn"

/**
 * Um critério dito em uma linha: o que atende vem com o visto, o que não atende
 * com o alerta. Toda tela que oferece salas usa os mesmos três critérios, então
 * usa também a mesma forma de dizê-los.
 */
export function Criterion({
  atende,
  children,
}: {
  atende: boolean
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[12.5px]",
        atende ? "text-success" : "text-warning",
      )}
    >
      {atende ? (
        <Check className="size-3.5" aria-hidden />
      ) : (
        <AlertTriangle className="size-3.5" aria-hidden />
      )}
      {children}
    </span>
  )
}
