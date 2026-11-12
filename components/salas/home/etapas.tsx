import { cn } from "cn"

import { Progress } from "@/components/ui/progress"
import { etapas } from "@/components/salas/home-data"

import { progressoPct } from "./logic"

/**
 * Uma linha por etapa: rótulo, estado à direita e a barra embaixo.
 *
 * O protótipo pinta a trilha com a MESMA cor do preenchimento (#d99a1b sobre
 * #d99a1b), o que faz toda barra parecer cheia — inclusive "0 de 9". As
 * larguras desenhadas (385/338/331/0) são proporcionais, então a intenção é
 * clara: mostrar progresso. Aqui a trilha é a cor em 25%, e o preenchimento,
 * sólido.
 */
export function Etapas() {
  return (
    <ul className="flex flex-col gap-3.5">
      {etapas.map((etapa) => {
        const pct = etapa.concluida
          ? 100
          : progressoPct(etapa.atual ?? 0, etapa.total ?? 0)
        const completa = etapa.concluida === true || pct === 100

        return (
          <li key={etapa.rotulo} className="flex flex-col gap-1.5">
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-bold text-foreground">
                {etapa.rotulo}
              </span>
              <span className="shrink-0 text-sm text-muted-foreground">
                {etapa.valor}
              </span>
            </span>
            <Progress
              value={pct}
              aria-label={etapa.rotulo}
              className={cn(
                "h-2 rounded-full",
                completa
                  ? "bg-primary/25 [&>[data-slot=progress-indicator]]:bg-primary"
                  : "bg-warning-solid/25 [&>[data-slot=progress-indicator]]:bg-warning-solid",
              )}
            />
          </li>
        )
      })}
    </ul>
  )
}
