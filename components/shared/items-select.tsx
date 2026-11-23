"use client";

import { useId, useState } from "react";
import { ChevronDown, X } from "lucide-react";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "cn";

export function ItensSelect({
  rotulo,
  itens,
  valores,
  onChange,
}: {
  rotulo: string;
  itens: string[];
  valores: string[];
  onChange: (valores: string[]) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const id = useId();

  function alternar(nome: string, marcado: boolean) {
    onChange(marcado ? [...valores, nome] : valores.filter((v) => v !== nome));
  }

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <div
          role="button"
          tabIndex={0}
          aria-label={rotulo}
          aria-expanded={aberto}
          onKeyDown={(evento) => {
            if (evento.key === "Enter" || evento.key === " ") {
              evento.preventDefault();
              setAberto((v) => !v);
            }
          }}
          className={cn(
            "flex min-h-9 min-w-[220px] cursor-pointer items-center gap-1.5 rounded-lg border border-input bg-card px-3 py-1 text-sm outline-none",
            "focus-visible:ring-2 focus-visible:ring-ring",
            aberto && "ring-2 ring-ring",
          )}
        >
          {valores.length ? (
            valores.map((nome) => (
              <span
                key={nome}
                className="inline-flex items-center gap-1 rounded-md bg-secondary py-0.5 pr-1 pl-1.5 text-[12.5px] font-medium text-secondary-foreground"
              >
                {nome}
                <button
                  type="button"
                  aria-label={`Tirar ${nome}`}
                  onClick={(evento) => {
                    evento.stopPropagation();
                    alternar(nome, false);
                  }}
                  className="grid size-4 place-items-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </span>
            ))
          ) : (
            <span className="text-muted-foreground">Qualquer item de vistoria</span>
          )}
          <ChevronDown
            aria-hidden
            className={cn(
              "ml-auto size-4 shrink-0 text-muted-foreground transition-transform",
              aberto && "rotate-180",
            )}
          />
        </div>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[248px] p-2">
        <p className="px-2 py-1 text-[12px] font-semibold text-muted-foreground">
          Em funcionamento
        </p>
        <div className="mt-1 flex flex-col">
          {itens.map((nome) => (
            <Label
              key={nome}
              htmlFor={`${id}-${nome}`}
              className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm font-normal text-foreground"
            >
              <Checkbox
                id={`${id}-${nome}`}
                checked={valores.includes(nome)}
                onCheckedChange={(marcado) => alternar(nome, marcado === true)}
              />
              {nome}
            </Label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
