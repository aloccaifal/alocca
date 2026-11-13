import { Info } from "lucide-react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

/**
 * O (i) que aparece ao lado de cada número. O protótipo desenha o affordance
 * mas não escreve o texto — os textos vivem em home-data.ts, revise os que
 * estiverem errados.
 */
export function Explicacao({
  assunto,
  texto,
}: {
  assunto: string
  texto: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`O que é: ${assunto}`}
          className="inline-grid size-4 shrink-0 place-items-center rounded-full text-muted-foreground outline-hidden hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <Info className="size-4" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-64 text-[13px]">
        {texto}
      </TooltipContent>
    </Tooltip>
  )
}
