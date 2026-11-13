import Link from "next/link"
import { Map } from "lucide-react"

import { Button } from "@/components/ui/button"
import { TooltipProvider } from "@/components/ui/tooltip"
import { hrefs, kpis, pendenciasTotal } from "@/components/salas/home-data"

import { Cartao } from "@/components/salas/cartao"
import { Etapas } from "./etapas"
import { KpiCard } from "./kpi-card"
import { MapaCard } from "./mapa-card"
import { Motivos } from "./motivos"
import { PendenciaList } from "./pendencia-list"
import { Saudacao } from "./greeting"

const TituloSecao =
  "text-base leading-5 font-semibold text-foreground"
const TituloMiudo =
  "text-xs leading-[18px] font-bold tracking-[0.96px] text-muted-foreground uppercase"

/** Tela Início (Figma 107:2). Só leitura: nada aqui escreve em servidor. */
export function Inicio({ nome }: { nome: string }) {
  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-1 flex-col gap-5 px-7 py-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <Saudacao nome={nome} />

          <Button asChild variant="outline">
            <Link href={hrefs.verMapa}>
              <Map />
              Ver mapa de salas
            </Link>
          </Button>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((kpi) => (
            <KpiCard key={kpi.id} kpi={kpi} />
          ))}
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <Cartao>
            <div className="flex flex-wrap items-start justify-between gap-3 px-6 py-4">
              <div className="flex flex-col gap-0.5">
                <h2 className={TituloSecao}>Pendências do semestre</h2>
                <p className="text-sm text-muted-foreground">
                  Resolva antes de divulgar o mapa.
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href={hrefs.verPendencias}>
                  Ver todas as {pendenciasTotal}
                </Link>
              </Button>
            </div>

            <div className="border-t border-border px-6 pt-5 pb-1">
              <Motivos />
            </div>

            <h3 className={`px-6 pt-3 pb-1 ${TituloMiudo}`}>Mais urgentes</h3>
            <PendenciaList />
          </Cartao>

          <div className="flex flex-col gap-5">
            <Cartao>
              <div className="px-6 py-4">
                <h2 className={TituloSecao}>Preparação do semestre</h2>
              </div>
              <div className="border-t border-border px-6 py-5">
                <Etapas />
              </div>
            </Cartao>

            <Cartao>
              <MapaCard />
            </Cartao>
          </div>
        </div>
      </div>
    </TooltipProvider>
  )
}
