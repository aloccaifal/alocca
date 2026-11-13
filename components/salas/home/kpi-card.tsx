import { cn } from "cn"

import type { Kpi } from "@/components/salas/home-data"

import { Cartao } from "@/components/salas/cartao"
import { Explicacao } from "@/components/salas/explicacao"
import { tomTile } from "./tom"

/** Card de número: tile de ícone, valor grande, rótulo e o (i). */
export function KpiCard({ kpi }: { kpi: Kpi }) {
  const Icone = kpi.icone

  return (
    <Cartao className="flex-row items-center gap-3.5 p-[16px_18px]">
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-[10px]",
          tomTile[kpi.tom],
        )}
      >
        <Icone className="size-5" aria-hidden />
      </span>

      <span className="flex min-w-0 flex-col gap-1.5">
        <span className="flex items-baseline gap-1.5">
          <span className="text-[26px] leading-[30px] font-semibold text-foreground">
            {kpi.valor}
          </span>
          {kpi.sufixo ? (
            <span className="text-sm text-muted-foreground">{kpi.sufixo}</span>
          ) : null}
        </span>
        <span className="flex items-center gap-1.5 text-sm leading-5 text-muted-foreground">
          <span>{kpi.rotulo}</span>
          <Explicacao assunto={kpi.rotulo} texto={kpi.explicacao} />
        </span>
      </span>
    </Cartao>
  )
}
