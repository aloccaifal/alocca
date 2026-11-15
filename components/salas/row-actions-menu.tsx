"use client";

import { Ellipsis } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * As ações de uma linha da tabela, atrás de um "⋯": a linha mostra o que a coisa
 * é; o que se pode fazer com ela aparece no menu, com o que desfaz em vermelho.
 * `rotulo` diz qual é a linha ("Ações do bloco BPRI"), para quem usa leitor de
 * tela — na tabela há muitos botões iguais, um por linha.
 */
export function RowActionsMenu({
  rotulo,
  itens,
}: {
  rotulo: string
  itens: ReactNode
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={rotulo}>
          <Ellipsis aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[200px]">
        {itens}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
