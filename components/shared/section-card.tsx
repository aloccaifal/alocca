import type { ComponentProps } from "react"
import { cn } from "cn"

import { Card } from "@/components/ui/card"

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
