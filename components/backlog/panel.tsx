"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { cn } from "cn"
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"

import { SectionCard } from "@/components/shared/section-card"
import { Notice } from "@/components/shared/notice"
import { FilterSelect } from "@/components/shared/filter-select"
import { Pagination } from "@/components/shared/pagination"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import {
  type ColunaOrdenavel,
  contarPorTipo,
  emOrdem,
  filtrarPorCursoETurno,
  filtrarPorTipo,
  faixaPaginacao,
  type FiltroNeutro,
  type Ordem,
  paginaDe,
  proximaOrdem,
  rotuloTotalPendencias,
  TODAS,
} from "./logic"
import type { TurmaDoVinculo } from "./server-adapter"
import {
  hrefTratar,
  ordemTurno,
  type Pendencia,
  type TipoPendenciaId,
  rotuloDoTipo,
  tomDoTipo,
  tipos,
} from "./backlog-data"

const colunas: {
  id: ColunaOrdenavel | null
  rotulo: string
  classe: string
}[] = [
  { id: "tipo", rotulo: "Tipo", classe: "w-[23%]" },
  { id: "turma", rotulo: "Turma e detalhe", classe: "w-[40%]" },
  { id: "curso", rotulo: "Curso", classe: "w-[19%]" },
  { id: "turno", rotulo: "Turno", classe: "w-[8%]" },
  { id: null, rotulo: "Ações", classe: "w-[10%]" },
]

const tamanhosPagina = [10, 25, 50]

const tomBadge: Record<"erro" | "alerta", string> = {
  erro: "bg-destructive text-white",
  alerta: "border-warning-border bg-warning-bg text-warning",
}

function TypeTag({ tipo }: { tipo: TipoPendenciaId }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-md px-2 py-[3px] text-xs font-semibold",
        tomBadge[tomDoTipo(tipo)],
      )}
    >
      {rotuloDoTipo(tipo)}
    </Badge>
  )
}

export function BacklogPanel({
  pendencias: doServidor,
  erroDeLeitura,
  tipoInicial,
}: {
  /** As pendências calculadas pelo servidor; a tela soma as aulas do PDF que a importação não gravou. */
  pendencias: Pendencia[]
  turmas: TurmaDoVinculo[]
  /** Por que as pendências não vieram do banco; a tela mostra só isto. */
  erroDeLeitura?: string
  /** O tipo da URL: o número da Início abre a lista já filtrada (RF059). */
  tipoInicial?: TipoPendenciaId
}) {
  const [tipo, setTipo] = useState<TipoPendenciaId | FiltroNeutro>(tipoInicial ?? TODAS)
  const [curso, setCurso] = useState<string>(TODAS)
  const [turno, setTurno] = useState<string>(TODAS)
  const [ordem, setOrdem] = useState<Ordem | null>(null)
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0])
  const [pagina, setPagina] = useState(1)

  const pendencias = doServidor
  const cursos = useMemo(
    () =>
      [...new Set(pendencias.map((p) => p.curso).filter((c): c is string => c !== null))].sort(
        new Intl.Collator("pt-BR").compare,
      ),
    [pendencias],
  )
  const turnos = useMemo(
    () => ordemTurno.filter((t) => pendencias.some((p) => p.turno === t)),
    [pendencias],
  )

  const porCursoEturno = useMemo(
    () => filtrarPorCursoETurno(pendencias, curso, turno),
    [pendencias, curso, turno],
  )
  const contagens = useMemo(
    () => contarPorTipo(porCursoEturno),
    [porCursoEturno],
  )
  const filtradas = useMemo(
    () => emOrdem(filtrarPorTipo(porCursoEturno, tipo), ordem),
    [porCursoEturno, tipo, ordem],
  )
  const paginaResultado = paginaDe(filtradas, pagina, porPagina)
  const haFiltro = tipo !== TODAS || curso !== TODAS || turno !== TODAS

  const limpar = () => {
    setTipo(TODAS)
    setCurso(TODAS)
    setTurno(TODAS)
    setPagina(1)
  }

  const faixa = faixaPaginacao(paginaResultado)

  if (erroDeLeitura) {
    return (
      <Notice tom="critico" titulo="Não deu para ler as pendências.">
        {erroDeLeitura}
      </Notice>
    )
  }

  return (
    <SectionCard>
      <div className="flex flex-col gap-4 px-6 pt-5 pb-4">
        <ToggleGroup
          type="single"
          value={tipo}
          onValueChange={(v) => {
            setTipo((v as TipoPendenciaId) || TODAS)
            setPagina(1)
          }}
          aria-label="Filtrar por tipo de pendência"

          spacing={1.5}
          className="flex-wrap"
        >
          <FilterChip
            id={TODAS}
            rotulo="Todas"
            quantidade={porCursoEturno.length}
            ativo={tipo === TODAS}
          />
          {tipos.map((t) => (
            <FilterChip
              key={t.id}
              id={t.id}
              rotulo={t.rotulo}
              quantidade={contagens[t.id]}
              ponto={t.tom}
              ativo={tipo === t.id}
            />
          ))}
        </ToggleGroup>

        <div className="flex flex-wrap items-center gap-3">
          <FilterSelect
            rotulo="Filtrar por curso"
            legenda="Todos os cursos"
            valor={curso}
            opcoes={cursos}
            onChange={(v) => {
              setCurso(v)
              setPagina(1)
            }}
          />

          <FilterSelect
            rotulo="Filtrar por turno"
            legenda="Todos os turnos"
            valor={turno}
            opcoes={turnos}
            onChange={(v) => {
              setTurno(v)
              setPagina(1)
            }}
          />

          <span className="ml-auto text-[13px] text-muted-foreground">
            {rotuloTotalPendencias(filtradas.length)}
          </span>
        </div>
      </div>

      <Table className="min-w-[860px]">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {colunas.map((coluna) => (
              <TableHead
                key={coluna.rotulo}
                className={cn(coluna.classe, "px-3")}
                aria-sort={
                  coluna.id && ordem?.coluna === coluna.id
                    ? ordem.direcao === "asc"
                      ? "ascending"
                      : "descending"
                    : undefined
                }
              >
                {coluna.id ? (
                  <button
                    type="button"
                    onClick={() => setOrdem(proximaOrdem(ordem, coluna.id!))}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary"
                  >
                    {coluna.rotulo}
                    {ordem?.coluna === coluna.id ? (
                      ordem.direcao === "asc" ? (
                        <ArrowUp className="size-3.5" aria-hidden />
                      ) : (
                        <ArrowDown className="size-3.5" aria-hidden />
                      )
                    ) : (
                      <ArrowUpDown className="size-3.5 opacity-40" aria-hidden />
                    )}
                  </button>
                ) : (
                  <span className="sr-only">{coluna.rotulo}</span>
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>

        <TableBody>
          {paginaResultado.itens.map((p) => (
            <TableRow key={p.id} className="hover:bg-secondary/60">
              <TableCell className="px-3">
                <TypeTag tipo={p.tipo} />
              </TableCell>

              <TableCell className="px-3 whitespace-normal">
                <Link
                  href={p.href ?? hrefTratar}
                  className="font-bold text-foreground hover:underline"
                >
                  {p.turma}
                </Link>
                <span className="block text-muted-foreground">{p.detalhe}</span>
              </TableCell>
              <TableCell className="px-3 whitespace-normal">
                {p.curso ?? <span className="text-muted-foreground">—</span>}
              </TableCell>
              <TableCell className="px-3 whitespace-normal">
                {p.turno}
              </TableCell>
              <TableCell className="px-3">
                <Button asChild variant="outline" size="sm">
                  <Link href={p.href ?? hrefTratar}>Resolver</Link>
                </Button>
              </TableCell>
            </TableRow>
          ))}

          {paginaResultado.total === 0 ? (
            <TableRow>
              <TableCell colSpan={colunas.length} className="px-3 py-10 text-center">
                <p className="text-muted-foreground">
                  Nenhuma pendência com estes filtros.
                </p>
                {haFiltro ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={limpar}
                  >
                    Limpar filtros
                  </Button>
                ) : null}
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>

      <Pagination
        porPagina={porPagina}
        opcoes={tamanhosPagina}
        onPorPagina={(n) => {
          setPorPagina(n)
          setPagina(1)
        }}
        onPagina={setPagina}
        paginaAtual={paginaResultado.paginaAtual}
        totalPaginas={paginaResultado.totalPaginas}
        faixa={faixa}
      />
    </SectionCard>
  )
}

function FilterChip({
  id,
  rotulo,
  quantidade,
  ponto,
  ativo,
}: {
  id: string
  rotulo: string
  quantidade: number

  ponto?: "erro" | "alerta"
  ativo: boolean
}) {
  return (
    <ToggleGroupItem
      value={id}
      aria-label={`${rotulo} (${quantidade})`}
      className={cn(
        "h-auto max-w-full gap-1.5 rounded-full py-[5px] pr-1.5 pl-3 text-left text-sm font-semibold whitespace-normal",

        "bg-secondary text-foreground hover:bg-accent",
        "data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary",
      )}
    >
      {ponto ? (
        <span
          aria-hidden
          className={cn(
            "size-[7px] shrink-0 rounded-full",
            ponto === "erro" ? "bg-destructive" : "bg-warning-solid",
          )}
        />
      ) : null}
      <span>{rotulo}</span>
      <span
        className={cn(
          "shrink-0 rounded-full px-1.5 text-xs font-semibold tabular-nums",

          ativo ? "bg-white/20 text-white" : "bg-card text-muted-foreground",
        )}
      >
        {quantidade}
      </span>
    </ToggleGroupItem>
  )
}
