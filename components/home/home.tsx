import type { ReactNode } from "react"
import Link from "next/link"
import { Map } from "lucide-react"

import { Button } from "@/components/ui/button"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { PendenciasDaTela } from "@/components/backlog/server-adapter"
import { Notice } from "@/components/shared/notice"
import { hrefs, type PainelDaInicio } from "@/components/home/home-data"

import { SectionCard } from "@/components/shared/section-card"
import { Steps } from "./steps"
import { KpiCard } from "./kpi-card"
import { RoomMapCard } from "./room-map-card"
import { Reasons } from "./reasons"
import { BacklogList } from "./backlog-list"
import { etapasDaInicio, kpisDaInicio } from "./logic"

const TituloSecao =
  "text-base leading-5 font-semibold text-foreground"
const TituloMiudo =
  "text-xs leading-[18px] font-bold tracking-[0.96px] text-muted-foreground uppercase"

/**
 * `saudacao` é o título com o nome de quem entrou. Vem de fora porque lê a
 * sessão e chega depois do resto da página (ver app/(private)/page.tsx).
 * `pendencias` e `painel` vêm do banco pelo mesmo motivo; enquanto não chegam, `undefined`.
 */
export function Home({
  saudacao,
  pendencias,
  painel,
}: {
  saudacao: ReactNode
  pendencias?: PendenciasDaTela
  painel?: PainelDaInicio
}) {
  const lidas = pendencias && !pendencias.erroDeLeitura ? pendencias : null
  const total = lidas ? lidas.pendencias.length : null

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

        {painel?.aviso ? (
          <Notice tom="atencao" titulo="Ainda não há o que mostrar na Início.">
            {painel.aviso}
          </Notice>
        ) : null}

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {kpisDaInicio(painel, total).map((kpi) => (
            <KpiCard key={kpi.id} kpi={kpi} />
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
                  {total ? <>Ver todas as {total}</> : "Ver todas"}
                </Link>
              </Button>
            </div>

            {lidas ? (
              <>
                <div className="border-t border-border px-6 pt-5 pb-1">
                  <Reasons pendencias={lidas.pendencias} turmas={lidas.turmas} />
                </div>

                <h3 className={`px-6 pt-3 pb-1 ${TituloMiudo}`}>Mais urgentes</h3>
                <BacklogList pendencias={lidas.pendencias} turmas={lidas.turmas} />
              </>
            ) : (
              <div className="border-t border-border px-6 py-5">
                {pendencias?.erroDeLeitura ? (
                  <Notice tom="critico" titulo="Não deu para ler as pendências.">
                    {pendencias.erroDeLeitura}
                  </Notice>
                ) : (
                  <p className="text-sm text-muted-foreground">Carregando as pendências…</p>
                )}
              </div>
            )}
          </SectionCard>

          <div className="flex flex-col gap-5">
            <SectionCard>
              <div className="px-6 py-4">
                <h2 className={TituloSecao}>Preparação do semestre</h2>
              </div>
              <div className="border-t border-border px-6 py-5">
                {painel ? (
                  <Steps etapas={etapasDaInicio(painel)} />
                ) : (
                  <p className="text-sm text-muted-foreground">Carregando a preparação…</p>
                )}
              </div>
            </SectionCard>

            <SectionCard>
              {painel ? (
                <RoomMapCard mapa={painel.mapa} />
              ) : (
                <p className="px-6 py-4 text-sm text-muted-foreground">Carregando o mapa…</p>
              )}
            </SectionCard>
          </div>
        </div>
      </div>
    </TooltipProvider>
  )
}
