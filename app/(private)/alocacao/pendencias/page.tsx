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
              Clique no nome da turma, ou em Resolver, para tratar.
            </p>
          </div>

          {/*
            O protótipo desenha a ação; divulgar o mapa é escrever versão nova e
            notificar quem consome — não existe serviço para isso ainda. Sai
            aria-disabled, não disabled: <button disabled> sai da ordem de tab,
            e o motivo só abriria no mouse. Assim o botão continua focável e o
            tooltip abre no foco, para quem não usa ponteiro. Clicar não faz
            nada porque não há handler — o que é exatamente o ponto.
          */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                aria-disabled
                className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60 aria-disabled:hover:bg-primary"
              >
                <CircleCheck />
                Marcar versão como divulgada
              </Button>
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
