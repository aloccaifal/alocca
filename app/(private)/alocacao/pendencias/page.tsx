import type { Metadata } from "next"
import { CircleCheck } from "lucide-react"

import { Explicacao } from "@/components/salas/explicacao"
import { explicacaoPendencias } from "@/components/salas/pendencias/pendencias-data"
import { PainelPendencias } from "@/components/salas/pendencias/painel"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export const metadata: Metadata = {
  title: "Pendências",
}

/**
 * Tela Pendências do semestre (Figma 170:2): título com o (i), a ação de
 * divulgar o mapa e o painel de filtros + tabela. Os dados são fixture — ver
 * pendencias-data.ts.
 */
export default function PendenciasPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider delayDuration={200}>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex flex-col">
            <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
              Pendências do semestre
              <Explicacao assunto="pendência" texto={explicacaoPendencias} />
            </h1>
            <p className="max-w-[600px] pt-1 text-sm text-muted-foreground">
              Turmas e aulas que precisam de atenção antes da divulgação do mapa.
              Clique numa linha para tratar.
            </p>
          </div>

          {/*
            O protótipo desenha a ação; divulgar o mapa é escrever versão nova e
            notificar quem consome — não existe serviço para isso ainda. Botão
            desativado com o motivo no tooltip: a tela fica fiel sem fingir que
            funciona. O <span> por volta é porque deficiente de ponteiro não
            dispara evento em <button disabled>, e sem ele o tooltip não abre.
          */}
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button disabled>
                  <CircleCheck />
                  Marcar versão como divulgada
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-64 text-[13px]">
              Ainda não existe divulgação de mapa no sistema: sem o serviço de
              versões, marcar a versão fica desativado.
            </TooltipContent>
          </Tooltip>
        </div>

        <PainelPendencias />
      </TooltipProvider>
    </div>
  )
}
