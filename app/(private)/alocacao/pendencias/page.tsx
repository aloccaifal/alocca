import type { Metadata } from "next"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import { explicacaoPendencias, tipoDaBusca } from "@/components/backlog/backlog-data"
import { BacklogPanel } from "@/components/backlog/panel"
import {
  AvisoVersaoMapa,
  MarcarVersaoButton,
} from "@/components/allocation/mark-version-button"
import {
  TooltipProvider,
} from "@/components/ui/tooltip"
import { divulgarMapaAction } from "@/lib/mapa/actions"
import { lerResumoDoMapa } from "@/lib/mapa/dados"
import { lerPendenciasDaTela } from "@/lib/pendencias/dados"

export const metadata: Metadata = {
  title: "Pendências",
}

type Busca = { tipo?: string | string[] }

export default function BacklogPage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider delayDuration={200}>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex flex-col">
            <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
              Pendências do semestre
              <InfoNote assunto="pendência" texto={explicacaoPendencias} />
            </h1>
            <p className="max-w-[600px] pt-1 text-sm text-muted-foreground">
              Turmas e aulas que precisam de atenção antes da divulgação do
              mapa. Clique no nome da turma, ou em Resolver, para tratar.
            </p>
          </div>

          <Suspense fallback={<MarcarVersaoButton divulgar={divulgarMapaAction} />}>
            <MarcarVersao />
          </Suspense>
        </div>

        <Suspense fallback={null}>
          <AvisoDoMapa />
        </Suspense>

        {/* O banco só responde na requisição. */}
        <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando as pendências…</p>}>
          <PainelDePendencias searchParams={searchParams} />
        </Suspense>
      </TooltipProvider>
    </div>
  )
}

/** `?tipo=` vem dos números da Início (RF059): a lista abre já filtrada. */
async function PainelDePendencias({ searchParams }: { searchParams: Promise<Busca> }) {
  const [{ pendencias, turmas, erroDeLeitura }, busca] = await Promise.all([lerPendenciasDaTela(), searchParams])
  const tipo = tipoDaBusca(busca.tipo)
  // A `key` refaz o painel quando outro número da Início troca o tipo da URL.
  return <BacklogPanel key={tipo ?? ""} pendencias={pendencias} turmas={turmas} erroDeLeitura={erroDeLeitura} tipoInicial={tipo} />
}

async function AvisoDoMapa() {
  return <AvisoVersaoMapa resumo={await lerResumoDoMapa()} />
}

async function MarcarVersao() {
  const [{ pendencias, erroDeLeitura }, resumo] = await Promise.all([lerPendenciasDaTela(), lerResumoDoMapa()])
  return <MarcarVersaoButton totalDePendencias={erroDeLeitura ? undefined : pendencias.length} resumo={resumo} divulgar={divulgarMapaAction} />
}
