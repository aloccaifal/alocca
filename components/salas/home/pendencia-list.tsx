import Link from "next/link"
import { ChevronRight } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  hrefs,
  pendencias,
  pendenciasOmitidas,
} from "@/components/salas/home-data"

/**
 * As pendências mais urgentes. "Resolver" leva à tela de pendências: é o
 * destino mais específico que existe hoje, não a pendência individual.
 */
export function PendenciaList() {
  return (
    <>
      <ul className="flex flex-col">
        {pendencias.map((p) => (
          <li
            key={p.id}
            className="flex items-center justify-between gap-3 border-b border-border px-5 py-2.5 last:border-b-0"
          >
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm leading-5">
                <span className="font-bold text-foreground">{p.turma}</span>
                <span className="text-muted-foreground"> · {p.motivo}</span>
              </span>
              <span className="truncate text-[11.5px] leading-[18px] text-muted-foreground">
                {p.detalhe}
              </span>
            </span>

            <Button asChild variant="outline" size="sm" className="shrink-0">
              <Link href={hrefs.verPendencias}>Resolver</Link>
            </Button>
          </li>
        ))}
      </ul>

      {pendenciasOmitidas > 0 ? (
        <Link
          href={hrefs.verPendencias}
          className="flex items-center gap-1.5 border-t border-border px-5 py-3 text-sm text-primary hover:underline"
        >
          Ver as outras {pendenciasOmitidas} pendências, com filtros por motivo,
          curso e turno
          <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      ) : null}
    </>
  )
}
