import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

/**
 * O (i) que explica um termo: um círculo com a letra, apagado até quem passe
 * por ele. Serve para o que nem todo mundo define igual — os textos vivem em
 * home-data.ts, revise os que estiverem errados.
 */
export function InfoNote({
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
          className="inline-grid size-4 shrink-0 place-items-center rounded-full border border-muted-foreground bg-background text-[10px] leading-none font-semibold text-muted-foreground outline-hidden hover:border-foreground hover:bg-foreground hover:text-background focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <span aria-hidden>i</span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="w-80 text-sm">
        <b className="font-semibold text-foreground">{assunto}</b>
        <p>{texto}</p>
      </TooltipContent>
    </Tooltip>
  )
}
