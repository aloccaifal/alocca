"use client"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import { TODAS } from "./filter-neutral"

export function FilterSelect({
  rotulo,
  legenda,
  valor,
  opcoes,
  rotuloDe,
  onChange,
}: {

  rotulo: string

  legenda: string
  valor: string
  opcoes: string[]

  rotuloDe?: (valor: string) => string
  onChange: (valor: string) => void
}) {
  return (
    <Select value={valor} onValueChange={onChange}>
      <SelectTrigger
        size="sm"
        className="h-9 w-auto gap-2 rounded-lg bg-card px-3"
        aria-label={rotulo}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value={TODAS}>{legenda}</SelectItem>
        {opcoes.map((opcao) => (
          <SelectItem key={opcao} value={opcao}>
            {rotuloDe ? rotuloDe(opcao) : opcao}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
