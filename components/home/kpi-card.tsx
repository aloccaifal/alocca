import Link from "next/link"
import { cn } from "cn"

import type { KpiComValor } from "@/components/home/home-data"

import { SectionCard } from "@/components/shared/section-card"
import { InfoNote } from "@/components/shared/info-note"
import { tomTile } from "./tone"

/**
 * `valor` nulo é o número que não deu para ler, ou que ainda não chegou: o card mostra "—".
 * O card todo leva à lista que o número conta, já filtrada (RF059); a explicação fica por cima do link.
 */
export function KpiCard({ kpi }: { kpi: KpiComValor }) {
  const Icone = kpi.icone

  return (
    <SectionCard className="relative flex-row items-center gap-3.5 p-[16px_18px] transition-colors hover:bg-muted/40 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring">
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
            {kpi.valor ?? "—"}
          </span>
          {kpi.sufixo && kpi.valor !== null ? (
            <span className="text-sm text-muted-foreground">{kpi.sufixo}</span>
          ) : null}
        </span>
        <span className="flex items-center gap-1.5 text-sm leading-5 text-muted-foreground">
          <Link
            href={kpi.href}
            className="underline-offset-2 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {kpi.rotulo}
          </Link>
          <span className="relative z-10 flex">
            <InfoNote assunto={kpi.rotulo} texto={kpi.explicacao} />
          </span>
        </span>
      </span>
    </SectionCard>
  )
}
