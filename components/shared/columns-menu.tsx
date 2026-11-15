"use client";

import { Columns3 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function ColumnsMenu({
  colunas,
  ocultas,
  onMudar,
}: {

  colunas: { coluna: string; rotulo: string }[];

  ocultas: Record<string, boolean>;
  onMudar: (ocultas: Record<string, boolean>) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Columns3 />
          Colunas
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[220px] gap-0 p-1">
        <p className="px-2 py-1.5 text-sm font-medium text-foreground">
          Mostrar colunas
        </p>
        {colunas.map(({ coluna, rotulo }) => (
          <label
            key={coluna}
            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground"
          >
            <Checkbox
              checked={!ocultas[coluna]}
              onCheckedChange={(marcado) =>
                onMudar({ ...ocultas, [coluna]: marcado !== true })
              }
            />
            {rotulo}
          </label>
        ))}
      </PopoverContent>
    </Popover>
  );
}
