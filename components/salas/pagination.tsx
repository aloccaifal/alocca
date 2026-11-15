"use client"

import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

/**
 * Rodapé de tabela paginada: linhas por página, faixa exibida, navegação e
 * "Página x de y". O que cada tela faz com o número escolhido é de quem chama
 * — em geral setar a página e voltar para a 1 quando muda o tamanho.
 *
 * `children` vai para a ponta esquerda da mesma faixa (Pendências não tem nada
 * ali; Turmas põe o botão de colunas).
 */
export function Pagination({
  porPagina,
  opcoes,
  onPorPagina,
  onPagina,
  paginaAtual,
  totalPaginas,
  faixa,
  children,
}: {
  porPagina: number
  opcoes: number[]
  /** Mudou quantas linhas cabem numa página. */
  onPorPagina: (quantidade: number) => void
  /** Mudou a página exibida. */
  onPagina: (pagina: number) => void
  paginaAtual: number
  totalPaginas: number
  /** "1–10 de 15"; ausente quando não há nada listado. */
  faixa?: string | null
  children?: React.ReactNode
}) {
  const naPrimeira = paginaAtual <= 1
  const naUltima = paginaAtual >= totalPaginas

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-t px-4 py-2.5">
      <div className="flex items-center gap-2.5">{children}</div>

      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
      <span className="text-[13px] text-muted-foreground">Linhas por página</span>
      <Select
        value={String(porPagina)}
        onValueChange={(v) => onPorPagina(Number(v))}
      >
        <SelectTrigger
          size="sm"
          className="h-8 w-[61px] gap-1 rounded-lg bg-card px-2.5"
          aria-label="Linhas por página"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          {opcoes.map((tamanho) => (
            <SelectItem key={tamanho} value={String(tamanho)}>
              {tamanho}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {faixa ? (
        <span className="text-[13px] text-muted-foreground tabular-nums">
          {faixa}
        </span>
      ) : null}

      <nav aria-label="Paginação" className="flex items-center gap-1.5">
        <PageButton
          rotulo="Primeira página"
          para={1}
          desabilitada={naPrimeira}
          onClick={onPagina}
        >
          <ChevronsLeft aria-hidden />
        </PageButton>
        <PageButton
          rotulo="Página anterior"
          para={paginaAtual - 1}
          desabilitada={naPrimeira}
          onClick={onPagina}
        >
          <ChevronLeft aria-hidden />
        </PageButton>
        <PageButton
          rotulo="Próxima página"
          para={paginaAtual + 1}
          desabilitada={naUltima}
          onClick={onPagina}
        >
          <ChevronRight aria-hidden />
        </PageButton>
        <PageButton
          rotulo="Última página"
          para={totalPaginas}
          desabilitada={naUltima}
          onClick={onPagina}
        >
          <ChevronsRight aria-hidden />
        </PageButton>
      </nav>

      <span className="text-[13px] text-muted-foreground">
        Página {paginaAtual} de {totalPaginas}
      </span>
      </div>
    </div>
  )
}

function PageButton({
  rotulo,
  para,
  desabilitada,
  onClick,
  children,
}: {
  rotulo: string
  para: number
  desabilitada: boolean
  onClick: (pagina: number) => void
  children: React.ReactNode
}) {
  return (
    <Button
      variant="outline"
      size="icon-sm"
      disabled={desabilitada}
      aria-label={rotulo}
      onClick={() => onClick(para)}
      className="bg-card"
    >
      {children}
    </Button>
  )
}
