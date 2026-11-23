"use client";

import { useState } from "react";
import type { mapa } from "@aloca/contracts";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { StatusChip } from "@/components/shared/status-chip";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "cn";

import { dataEmDia } from "./map-view";

/** O conteúdo antes ou depois: `null` é a sala que não estava no mapa (nova) ou que saiu dele. */
const conteudo = (texto: string | null) => texto ?? "fora do mapa";

export function VersoesTela({ versoes, erroDeLeitura }: { versoes: mapa.VersaoDoMapa[]; erroDeLeitura?: string }) {
  const [escolhida, setEscolhida] = useState<number | null>(null);

  if (erroDeLeitura) {
    return (
      <Notice tom="critico" titulo="Não deu para ler as versões do mapa.">
        {erroDeLeitura}
      </Notice>
    );
  }
  if (versoes.length === 0) {
    return (
      <SectionCard>
        <div className="px-5 py-10 text-center">
          <b className="block text-sm">Nenhuma versão divulgada</b>
          <span className="mt-1 block text-sm text-muted-foreground">
            A primeira versão nasce quando o mapa é marcado como divulgado.
          </span>
        </div>
      </SectionCard>
    );
  }

  const vigente = versoes.find((v) => v.vigente) ?? versoes[0];
  const atual = versoes.find((v) => v.numero === escolhida) ?? vigente;
  const anterior = versoes.find((v) => v.numero === atual.numero - 1);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <SectionCard>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Versão</TableHead>
                <TableHead className="text-right">Divulgada em</TableHead>
                <TableHead>Por</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {versoes.map((v) => (
                <TableRow
                  key={v.id}
                  className={cn(v === atual && "bg-success-bg")}
                >
                  <TableCell>
                    <button
                      type="button"
                      aria-pressed={v === atual}
                      onClick={() => setEscolhida(v.numero)}
                      className="font-bold underline-offset-2 hover:underline focus-visible:outline-none"
                    >
                      Versão {v.numero}
                    </button>
                    {v === vigente ? (
                      <StatusChip tom="ok" className="ml-2">
                        vigente
                      </StatusChip>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {dataEmDia(v.divulgadaEm)}
                  </TableCell>
                  <TableCell>{v.divulgadaPor.nome}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </SectionCard>

      <SectionCard>
        <SectionTitle
          titulo={`Mudanças da versão ${atual.numero}`}
          descricao={
            anterior ? `Comparada com a versão ${anterior.numero}` : "Primeira versão do semestre"
          }
          acao={
            <Link href="/salas/mapa" className={cn(buttonVariants({ variant: "outline" }))}>
              <ArrowLeft />
              Voltar ao mapa
            </Link>
          }
        />

        {atual.mudancas === null ? (
          <div className="border-t px-5 py-10 text-center">
            <b className="block text-sm">Sem comparação</b>
            <span className="mt-1 block text-sm text-muted-foreground">
              Esta versão ou a anterior não tem a cópia do mapa, então não dá para listar o que mudou.
            </span>
          </div>
        ) : atual.mudancas.length ? (
          <div className="overflow-x-auto border-t px-5 py-4">
            {atual.observacao ? (
              <p className="pb-3 text-sm text-muted-foreground italic">{atual.observacao}</p>
            ) : null}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sala e turno</TableHead>
                  <TableHead>Antes</TableHead>
                  <TableHead>Depois</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {atual.mudancas.map((m) => (
                  <TableRow key={`${m.sala.id}-${m.turno.id}`}>
                    <TableCell className="font-mono text-[12.5px]">
                      {m.sala.codigo} · {m.turno.nome}
                    </TableCell>
                    <TableCell>
                      <del className="text-muted-foreground">{conteudo(m.antes)}</del>
                    </TableCell>
                    <TableCell>
                      <b>{conteudo(m.depois)}</b>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="border-t px-5 py-10 text-center">
            <b className="block text-sm">Sem comparação</b>
            <span className="mt-1 block text-sm text-muted-foreground">
              {anterior ? "Nada mudou em relação à versão anterior." : "A versão 1 é o ponto de partida do semestre."}
            </span>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
