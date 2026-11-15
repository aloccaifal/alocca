import type { ComponentProps } from "react"
import { cn } from "cn"

import { Card } from "@/components/ui/card"

/**
 * Card desta tela: borda, raio 12px e sombra leve — o Card base já é exatamente
 * isso. O que aqui só atrapalha é o gap-6/py-6/pb-6 que o Card traz por padrão.
 */
export function SectionCard({ className, ...props }: ComponentProps<typeof Card>) {
  return (
    <Card
      className={cn(
        "gap-0 overflow-hidden p-0 shadow-sm",
        className,
      )}
      {...props}
    />
  )
}
