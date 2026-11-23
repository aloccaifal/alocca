"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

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

import { dataEmDia, useVersoesMapa } from "../allocation/versions-store";

export function VersoesTela() {
  const versoes = useVersoesMapa();
  const [escolhida, setEscolhida] = useState<number | null>(null);

  const vigente = versoes[0];
  const atual = versoes.find((v) => v.versao === escolhida) ?? vigente;
  const anterior = versoes.find((v) => v.versao === atual.versao - 1);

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
                  key={v.versao}
                  className={cn(v === atual && "bg-success-bg")}
                >
                  <TableCell>
                    <button
                      type="button"
                      aria-pressed={v === atual}
                      onClick={() => setEscolhida(v.versao)}
                      className="font-bold underline-offset-2 hover:underline focus-visible:outline-none"
                    >
                      Versão {v.versao}
                    </button>
                    {v === vigente ? (
                      <StatusChip tom="ok" className="ml-2">
                        vigente
                      </StatusChip>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {dataEmDia(v.data)}
                  </TableCell>
                  <TableCell>{v.por}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </SectionCard>

      <SectionCard>
        <SectionTitle
          titulo={`Mudanças da versão ${atual.versao}`}
          descricao={
            anterior ? `Comparada com a versão ${anterior.versao}` : "Primeira versão do semestre"
          }
          acao={
            <Link href="/salas/mapa" className={cn(buttonVariants({ variant: "outline" }))}>
              <ArrowLeft />
              Voltar ao mapa
            </Link>
          }
        />

        {atual.mudancas.length ? (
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
                  <TableRow key={`${m.onde}-${m.antes}-${m.depois}`}>
                    <TableCell className="font-mono text-[12.5px]">{m.onde}</TableCell>
                    <TableCell>
                      <del className="text-muted-foreground">{m.antes}</del>
                    </TableCell>
                    <TableCell>
                      <b>{m.depois}</b>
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
              A versão 1 é o ponto de partida do semestre.
            </span>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
