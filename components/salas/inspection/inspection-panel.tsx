"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Search } from "lucide-react";

import { Notice } from "@/components/salas/notice";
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
import { useBlocos, useRascunhosVistoria, useSalas } from "../registry/registry-store";

import {
  gruposDeVistoria,
  gruposRotulo,
  progressoPorBloco,
  salasParaVistoria,
  type GrupoVistoria,
} from "./inspection-logic";
import { explicacoesVistoria } from "./inspection-data";

type Coluna = "sala" | "cadeiras" | "defeitos" | "vistoria"
type Ordem = { coluna: Coluna; direcao: "asc" | "desc" } | null

const comparador = new Intl.Collator("pt-BR");

function proximaOrdem(atual: Ordem, coluna: Coluna): Ordem {
  if (!atual || atual.coluna !== coluna) return { coluna, direcao: "asc" };
  if (atual.direcao === "asc") return { coluna, direcao: "desc" };
  return null;
}

/**
 * O campus medido sala por sala. A capacidade que a alocação usa vem da vistoria,
 * então a tela existe para mostrar o que ainda não foi medido — e o que foi medido
 * e voltou a precisar de conferência.
 */
export function InspectionPanel() {
  const salas = useSalas();
  const blocos = useBlocos();
  const rascunhos = useRascunhosVistoria();

  const [bloco, setBloco] = useState<string>("");
  const [termo, setTermo] = useState("");
  const [grupo, setGrupo] = useState<GrupoVistoria>("");
  const [ordem, setOrdem] = useState<Ordem>({ coluna: "sala", direcao: "asc" });

  const filtradas = salasParaVistoria(salas, rascunhos, { bloco, termo, grupo });
  const contagem = gruposDeVistoria(
    salas.filter((s) => !bloco || s.bloco === bloco),
    rascunhos,
  );
  const progresso = progressoPorBloco(salas);

  const emOrdem = useMemo(() => {
    if (!ordem) return filtradas;
    const sinal = ordem.direcao === "asc" ? 1 : -1;
    return [...filtradas].sort((a, b) => {
      if (ordem.coluna === "cadeiras") return ((a.cadeiras ?? -1) - (b.cadeiras ?? -1)) * sinal;
      if (ordem.coluna === "defeitos")
        return (defeitosDaSala(a).length - defeitosDaSala(b).length) * sinal;
      if (ordem.coluna === "vistoria")
        return comparador.compare(a.vistoria ?? "", b.vistoria ?? "") * sinal;
      return comparador.compare(a.codigo, b.codigo) * sinal;
    });
  }, [filtradas, ordem]);

  const cabecalho = (coluna: Coluna, rotulo: string, classe?: string) => (
    <TableHead
      className={classe}
      aria-sort={ordem?.coluna === coluna ? (ordem.direcao === "asc" ? "ascending" : "descending") : undefined}
    >
      <button
        type="button"
        onClick={() => setOrdem(proximaOrdem(ordem, coluna))}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary"
      >
        {rotulo}
        {ordem?.coluna === coluna ? (
          ordem.direcao === "asc" ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />
        ) : null}
      </button>
    </TableHead>
  );

  return (
    <>
      <SectionCard>
        <SectionTitle
          titulo="Progresso por bloco"
          descricao="Sala vistoriada é sala com capacidade conhecida. Sem isso, a alocação escolhe sala no escuro."
          info={{ assunto: "vistoria", texto: explicacoesVistoria.lista }}
        />
        <ul className="grid gap-2.5 px-5 pb-5 lg:grid-cols-2">
          {progresso.map((b) => (
            <li key={b.sigla} className="grid gap-1">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-semibold">{blocos[b.sigla] ?? b.sigla}</span>
                <span className="tabular-nums text-muted-foreground">
                  {b.feitas} de {b.ativas}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${b.ativas ? Math.round((b.feitas / b.ativas) * 100) : 0}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      </SectionCard>

      <SectionCard>
        <SectionTitle
          titulo="Salas para vistoriar"
          descricao="Só as salas ativas: sala desativada não entra no semestre."
          extra={
            <span className="text-[13px] text-muted-foreground">
              {filtradas.length} de {contagem[""]} salas
            </span>
          }
        />

        <div className="flex flex-wrap items-center gap-2.5 px-5 pb-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-[280px]">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder="Buscar pelo código"
              aria-label="Buscar sala pelo código"
              className="h-9 bg-secondary pr-2.5 pl-8"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Chip rotulo="Todos os blocos" ativo={bloco === ""} onClick={() => setBloco("")} />
            {Object.entries(blocos).map(([sigla, nome]) => (
              <Chip key={sigla} rotulo={nome} ativo={bloco === sigla} onClick={() => setBloco(sigla)} />
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 px-5 pb-3">
          {gruposRotulo.map((g) => (
            <Chip
              key={g.valor || "todas"}
              rotulo={`${g.rotulo} ${contagem[g.valor]}`}
              ativo={grupo === g.valor}
              onClick={() => setGrupo(g.valor)}
            />
          ))}
        </div>

        {emOrdem.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <p className="text-[15px] font-semibold">Nenhuma sala aqui</p>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Mude o bloco, a busca ou a situação.
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {cabecalho("sala", "Sala", "w-[16%]")}
                {cabecalho("cadeiras", "Cadeiras", "w-[12%]")}
                {cabecalho("defeitos", "Itens com defeito", "w-[30%]")}
                {cabecalho("vistoria", "Vistoria")}
                <TableHead className="w-[130px]">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {emOrdem.map((sala) => {
                const defeitos = defeitosDaSala(sala);
                const rascunho = rascunhos[sala.codigo];
                return (
                  <TableRow key={sala.codigo}>
                    <TableCell className="font-mono font-semibold">{sala.codigo}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {sala.cadeiras ?? <span className="text-muted-foreground">não informada</span>}
                    </TableCell>
                    <TableCell className="text-[13px]">
                      {defeitos.length ? (
                        <span className="font-medium text-warning">{defeitos.join(", ")}</span>
                      ) : (
                        <span className="text-muted-foreground">nenhum</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {rascunho ? (
                        <StatusChip tom="info">rascunho de {rascunho.em}</StatusChip>
                      ) : null}{" "}
                      {sala.vistoria ? (
                        <StatusChip tom="ok">feita em {sala.vistoria}</StatusChip>
                      ) : (
                        <StatusChip tom="atencao">pendente</StatusChip>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button type="button" size="sm" variant={sala.vistoria ? "outline" : "default"} asChild>
                        <Link href={`/preparacao/vistoria/${sala.codigo}`}>
                          {rascunho ? "Continuar" : sala.vistoria ? "Rever" : "Vistoriar"}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </SectionCard>

      <Notice tom="info" titulo="O que a vistoria muda">
        {explicacoesVistoria.concluir}
      </Notice>
    </>
  );
}

function Chip({ rotulo, ativo, onClick }: { rotulo: string; ativo: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={cn(
        "rounded-md px-3 py-1 text-[12.5px] transition-colors",
        ativo ? "bg-primary text-primary-foreground" : "text-secondary-foreground hover:bg-secondary",
      )}
    >
      {rotulo}
    </button>
  );
}
