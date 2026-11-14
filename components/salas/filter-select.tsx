"use client"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import { TODAS } from "./filter-neutral"

/**
 * Select de filtro com opção neutra. Curso, turno e situação são o mesmo
 * controle sobre conjuntos diferentes — um componente a menos de diferença
 * entre eles. Quem chama decide o que fazer com o valor; aqui só o controle.
 */
export function FilterSelect({
  rotulo,
  legenda,
  valor,
  opcoes,
  rotuloDe,
  onChange,
}: {
  /** Nome acessível do gatilho, ex.: "Filtrar por curso". */
  rotulo: string
  /** Rótulo da opção que desliga o filtro, ex.: "Todos os cursos". */
  legenda: string
  valor: string
  opcoes: string[]
  /**
   * Quando o valor que filtra não é o que se lê na tela — situação filtra por
   * "sem-sala" e mostra "Sem sala". Identidade por omissão.
   */
  rotuloDe?: (valor: string) => string
  onChange: (valor: string) => void
}) {
  return (
    <Select value={valor} onValueChange={onChange}>
      <SelectTrigger
        size="sm"
        className="h-9 w-auto gap-2 rounded-lg bg-background px-3"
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
