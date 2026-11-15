import type { ReactNode } from "react"
import { AlertTriangle, Check } from "lucide-react"
import { cn } from "cn"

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
