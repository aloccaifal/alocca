import type { ComponentProps } from "react"
import { cn } from "cn"

import { Card } from "@/components/ui/card"

/**
 * Card desta tela: raio 14px e sombra de duas camadas, como no protótipo.
 * O Card base traz gap-6/py-6/pb-6 que aqui só atrapalham.
 */
export function SectionCard({ className, ...props }: ComponentProps<typeof Card>) {
  return (
    <Card
      className={cn(
        "gap-0 overflow-hidden rounded-[14px] p-0 shadow-[0_1px_3px_rgba(0,0,0,0.10),0_1px_2px_rgba(0,0,0,0.10)]",
        className,
      )}
      {...props}
    />
  )
}
