"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";

import { ColumnsMenu } from "@/components/salas/columns-menu";
import { EmptyState } from "@/components/salas/empty-state";
import { FilterChip } from "@/components/salas/filter-chip";
import { Pagination } from "@/components/salas/pagination";
import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { StatusChip } from "@/components/salas/status-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "cn";

import { defeitosDaSala } from "../allocation/logic";
import { faixaPaginacao, paginaDe } from "../pagination-logic";
import {
  useBlocos,
  useRascunhosVistoria,
  useSalas,
} from "../registry/registry-store";

import {
  gruposDeVistoria,
  gruposRotulo,
  progressoPorBloco,
  salasParaVistoria,
  type GrupoVistoria,
} from "./inspection-logic";

const tamanhosPagina = [10, 25, 50];

/** O que a linha pode mostrar ou não; sala e ação ficam sempre. */
const COLUNAS_OPCIONAIS = [
  { coluna: "cadeiras", rotulo: "Cadeiras" },
  { coluna: "defeitos", rotulo: "Itens com defeito" },
  { coluna: "vistoria", rotulo: "Vistoria" },
];

type Coluna = "sala" | "cadeiras" | "defeitos" | "vistoria";
type Ordem = { coluna: Coluna; direcao: "asc" | "desc" } | null;

const comparador = new Intl.Collator("pt-BR");

function proximaOrdem(atual: Ordem, coluna: Coluna): Ordem {
  if (!atual || atual.coluna !== coluna) return { coluna, direcao: "asc" };
  if (atual.direcao === "asc") return { coluna, direcao: "desc" };
  return null;
}

/**
 * O campus medido bloco por bloco, sala por sala. A capacidade que a alocação usa
 * vem da vistoria, então a tela abre com o que ainda falta medir em cada bloco —
 * escolher o bloco acima filtra a lista abaixo.
 */
export function InspectionPanel() {
  const salas = useSalas();
  const blocos = useBlocos();
  const rascunhos = useRascunhosVistoria();

  const siglas = Object.keys(blocos);
  const [bloco, setBloco] = useState(siglas[0] ?? "");
  const [termo, setTermo] = useState("");
  const [grupo, setGrupo] = useState<GrupoVistoria>("");
  const [ordem, setOrdem] = useState<Ordem>({ coluna: "sala", direcao: "asc" });
  const [ocultas, setOcultas] = useState<Record<string, boolean>>({});
  const [porPagina, setPorPagina] = useState(tamanhosPagina[0]);
  const [pagina, setPagina] = useState(1);

  const doBloco = salas.filter(
    (s) => s.bloco === bloco && s.situacao === "Ativa",
  );
  const filtradas = salasParaVistoria(salas, rascunhos, {
    bloco,
    termo,
    grupo,
  });
  const contagem = gruposDeVistoria(doBloco, rascunhos);
  const progresso = progressoPorBloco(salas);

  const emOrdem = useMemo(() => {
    if (!ordem) return filtradas;
    const sinal = ordem.direcao === "asc" ? 1 : -1;
    return [...filtradas].sort((a, b) => {
      if (ordem.coluna === "cadeiras")
        return ((a.cadeiras ?? -1) - (b.cadeiras ?? -1)) * sinal;
      if (ordem.coluna === "defeitos")
        return (defeitosDaSala(a).length - defeitosDaSala(b).length) * sinal;
      if (ordem.coluna === "vistoria")
        return comparador.compare(a.vistoria ?? "", b.vistoria ?? "") * sinal;
      return comparador.compare(a.codigo, b.codigo) * sinal;
    });
  }, [filtradas, ordem]);

  const paginaResultado = paginaDe(emOrdem, pagina, porPagina);

  const cabecalho = (coluna: Coluna, rotulo: string, classe?: string) => (
    <TableHead
      className={classe}
      aria-sort={
        ordem?.coluna === coluna
          ? ordem.direcao === "asc"
            ? "ascending"
            : "descending"
          : undefined
      }
    >
      <button
        type="button"
        onClick={() => setOrdem(proximaOrdem(ordem, coluna))}
        className="-ml-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-foreground hover:bg-accent hover:text-accent-foreground"
      >
        {rotulo}
        <span
          className={cn(
            "inline-flex opacity-50",
            ordem?.coluna === coluna && "opacity-100",
          )}
        >
          {ordem?.coluna !== coluna ? (
            <ArrowUpDown className="size-3.5" aria-hidden />
          ) : ordem.direcao === "desc" ? (
            <ArrowDown className="size-3.5" aria-hidden />
          ) : (
            <ArrowUp className="size-3.5" aria-hidden />
          )}
        </span>
      </button>
    </TableHead>
  );

  return (
    <>
      <div className="grid gap-3.5 sm:[grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
        {progresso.map((b) => (
          <button
            key={b.sigla}
            type="button"
            aria-pressed={b.sigla === bloco}
            onClick={() => {
              setBloco(b.sigla);
              setPagina(1);
            }}
            className={cn(
              "grid gap-2 rounded-xl border bg-card px-4 py-3.5 text-left shadow-sm transition-colors hover:border-primary/60",
              b.sigla === bloco
                ? "border-primary ring-1 ring-primary"
                : "border-border",
            )}
          >
            <b className="text-[14px] font-semibold">
              {blocos[b.sigla] ?? b.sigla}
            </b>
            <span className="text-[12.5px] text-muted-foreground tabular-nums">
              {b.feitas} de {b.ativas} salas
            </span>
            <span
              aria-hidden
              className={cn(
                "block h-2 overflow-hidden rounded-full",
                b.feitas < b.ativas ? "bg-warning-solid/25" : "bg-primary/20",
              )}
            >
              <span
                className={cn(
                  "block h-full rounded-full",
                  b.feitas < b.ativas ? "bg-warning-solid" : "bg-primary",
                )}
                style={{
                  width: `${b.ativas ? Math.round((b.feitas / b.ativas) * 100) : 0}%`,
                }}
              />
            </span>
          </button>
        ))}
      </div>

      <SectionCard>
        <SectionTitle
          titulo={blocos[bloco] ?? "Salas"}
          extra={
            <span className="text-[13px] text-muted-foreground tabular-nums">
              {filtradas.length} {filtradas.length === 1 ? "sala" : "salas"}
            </span>
          }
        />

        <div className="flex flex-wrap items-center gap-2.5 px-6 pt-5 pb-3.5">
          <div className="relative min-w-[220px] flex-1 max-w-[340px]">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={termo}
              onChange={(e) => {
                setTermo(e.target.value);
                setPagina(1);
              }}
              placeholder="Buscar sala pelo código"
              aria-label="Buscar sala pelo código"
              className="h-9 bg-card pr-2.5 pl-8"
            />
          </div>
          <div
            role="group"
            aria-label="Filtrar salas"
            className="flex flex-wrap gap-1.5"
          >
            {gruposRotulo.map((g) => (
              <FilterChip
                key={g.valor || "todas"}
                rotulo={g.rotulo}
                quantidade={contagem[g.valor]}
                ativo={grupo === g.valor}
                onClick={() => {
                  setGrupo(g.valor);
                  setPagina(1);
                }}
              />
            ))}
          </div>
        </div>

        {paginaResultado.itens.length === 0 ? (
          <EmptyState
            titulo="Nenhuma sala encontrada"
            texto="Mude a busca ou o filtro."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {cabecalho("sala", "Sala", "w-[16%]")}
                {!ocultas.cadeiras &&
                  cabecalho("cadeiras", "Cadeiras", "w-[12%]")}
                {!ocultas.defeitos &&
                  cabecalho("defeitos", "Itens com defeito", "w-[30%]")}
                {!ocultas.vistoria && cabecalho("vistoria", "Vistoria")}
                <TableHead className="w-[130px]">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginaResultado.itens.map((sala) => {
                const defeitos = defeitosDaSala(sala);
                const rascunho = rascunhos[sala.codigo];
                return (
                  <TableRow key={sala.codigo}>
                    <TableCell className="font-mono font-semibold">
                      {sala.codigo}
                    </TableCell>
                    {!ocultas.cadeiras && (
                      <TableCell className="text-right tabular-nums">
                        {sala.cadeiras ?? (
                          <span className="text-muted-foreground">
                            não informada
                          </span>
                        )}
                      </TableCell>
                    )}
                    {!ocultas.defeitos && (
                      <TableCell className="text-[13px]">
                        {defeitos.length ? (
                          <span className="font-medium text-warning">
                            {defeitos.join(", ")}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">nenhum</span>
                        )}
                      </TableCell>
                    )}
                    {!ocultas.vistoria && (
                      <TableCell>
                        {rascunho ? (
                          <StatusChip tom="info">
                            rascunho de {rascunho.em}
                          </StatusChip>
                        ) : null}{" "}
                        {sala.vistoria ? (
                          <StatusChip tom="ok">
                            feita em {sala.vistoria}
                          </StatusChip>
                        ) : (
                          <StatusChip tom="atencao">pendente</StatusChip>
                        )}
                      </TableCell>
                    )}
                    <TableCell>
                      <Button
                        type="button"
                        size="sm"
                        variant={sala.vistoria ? "outline" : "default"}
                        asChild
                      >
                        <Link href={`/preparacao/vistoria/${sala.codigo}`}>
                          {rascunho
                            ? "Continuar"
                            : sala.vistoria
                              ? "Rever"
                              : "Vistoriar"}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        <Pagination
          porPagina={porPagina}
          opcoes={tamanhosPagina}
          onPorPagina={(n) => {
            setPorPagina(n);
            setPagina(1);
          }}
          onPagina={setPagina}
          paginaAtual={paginaResultado.paginaAtual}
          totalPaginas={paginaResultado.totalPaginas}
          faixa={faixaPaginacao(paginaResultado)}
        >
          <ColumnsMenu
            colunas={COLUNAS_OPCIONAIS}
            ocultas={ocultas}
            onMudar={setOcultas}
          />
        </Pagination>
      </SectionCard>
    </>
  );
}
