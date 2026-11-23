import type { ReactNode } from "react"
import Link from "next/link"
import { Map } from "lucide-react"

import { Button } from "@/components/ui/button"
import { TooltipProvider } from "@/components/ui/tooltip"
import { TotalDePendencias } from "@/components/backlog/store"
import { hrefs, kpis } from "@/components/home/home-data"

import { SectionCard } from "@/components/shared/section-card"
import { Steps } from "./steps"
import { KpiCard } from "./kpi-card"
import { RoomMapCard } from "./room-map-card"
import { Reasons } from "./reasons"
import { BacklogList } from "./backlog-list"

const TituloSecao =
  "text-base leading-5 font-semibold text-foreground"
const TituloMiudo =
  "text-xs leading-[18px] font-bold tracking-[0.96px] text-muted-foreground uppercase"

/**
 * `saudacao` é o título com o nome de quem entrou. Vem de fora porque lê a
 * sessão e chega depois do resto da página (ver app/(private)/page.tsx).
 */
export function Home({ saudacao }: { saudacao: ReactNode }) {
  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-1 flex-col gap-5 px-7 py-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          {saudacao}

          <Button asChild variant="outline">
            <Link href={hrefs.verMapa}>
              <Map />
              Ver mapa de salas
            </Link>
          </Button>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((kpi) => (
            <KpiCard
              key={kpi.id}
              kpi={kpi}
              valor={kpi.id === "pendencias" ? <TotalDePendencias /> : undefined}
            />
          ))}
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <SectionCard>
            <div className="flex flex-wrap items-start justify-between gap-3 px-6 py-4">
              <div className="flex flex-col gap-0.5">
                <h2 className={TituloSecao}>Pendências do semestre</h2>
                <p className="text-sm text-muted-foreground">
                  Resolva antes de divulgar o mapa.
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href={hrefs.verPendencias}>
                  Ver todas as <TotalDePendencias />
                </Link>
              </Button>
            </div>

            <div className="border-t border-border px-6 pt-5 pb-1">
              <Reasons />
            </div>

            <h3 className={`px-6 pt-3 pb-1 ${TituloMiudo}`}>Mais urgentes</h3>
            <BacklogList />
          </SectionCard>

          <div className="flex flex-col gap-5">
            <SectionCard>
              <div className="px-6 py-4">
                <h2 className={TituloSecao}>Preparação do semestre</h2>
              </div>
              <div className="border-t border-border px-6 py-5">
                <Steps />
              </div>
            </SectionCard>

            <SectionCard>
              <RoomMapCard />
            </SectionCard>
          </div>
        </div>
      </div>
    </TooltipProvider>
  )
}
