import type { Metadata } from "next"
import { Plus, Upload } from "lucide-react"

import { Explicacao } from "@/components/salas/explicacao"
import { PainelTurmas } from "@/components/salas/turmas/painel"
import { explicacaoTurmas } from "@/components/salas/turmas/turmas-data"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export const metadata: Metadata = {
  title: "Turmas",
}

/**
 * Tela Turmas do semestre (Figma 110:2): título com o (i), as duas ações de
 * topo e o painel de busca + filtros + tabela. Os dados são fixture — ver
 * turmas-data.ts.
 */
export default function TurmasPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider delayDuration={200}>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex flex-col">
            <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
              Turmas do semestre
              <Explicacao assunto="turma" texto={explicacaoTurmas} />
            </h1>
            <p className="max-w-[600px] pt-1 text-sm text-muted-foreground">
              Atribua a sala de referência de cada turma no seu turno. As aulas
              da turma herdam a sala, exceto laboratórios e disciplinas fora da
              sala. As turmas vêm do horário oficial; as que chegarem depois
              podem ser incluídas aqui.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {/*
              As duas ações do protótipo mexem em dados que ainda não têm
              serviço: importar estimativas é ler planilha do SISU, incluir turma
              é escrever cadastro. aria-disabled em vez de disabled mantém os
              botões focáveis e o motivo abre no teclado, como em Pendências.
            */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  aria-disabled
                  variant="outline"
                  className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
                >
                  <Upload />
                  Importar estimativas de alunos
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-64 text-[13px]">
                Ainda não há importação de planilha: sem o serviço que lê as
                estimativas do SISU, o botão fica desativado.
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  aria-disabled
                  className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60 aria-disabled:hover:bg-primary"
                >
                  <Plus />
                  Incluir turma
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-64 text-[13px]">
                Incluir turma é abrir o diálogo de cadastro, que ainda não existe
                no sistema.
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        <PainelTurmas />
      </TooltipProvider>
    </div>
  )
}
