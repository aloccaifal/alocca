"use client";

import { useState } from "react";
import { Download } from "lucide-react";

import { Notice } from "@/components/shared/notice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

import { semestre } from "../layout/header-data";
import type { Turma, Turno } from "../classes/classes-data";
import { useBlocos } from "../registry/registry-store";
import { linhasDoMapa } from "./map-logic";
import {
  baixarCsv,
  csvDoMapa,
  htmlDoDocumento,
  imprimirDocumento,
  nomeDoArquivo,
  tabelaDoMapa,
  type EscopoExporte,
  type FiltrosMapa,
  type FormatoExporte,
} from "./exportar-logica";

function dataDeHoje(): string {
  return new Date().toLocaleDateString("pt-BR");
}

export function ExportarMapaDialog({
  turmas,
  filtros,
  versao,
  onFechar,
}: {
  turmas: Turma[];
  filtros: FiltrosMapa;
  versao: number;
  onFechar: () => void;
}) {
  const blocos = useBlocos();
  const [formato, setFormato] = useState<FormatoExporte>("pdf");
  const [escopo, setEscopo] = useState<EscopoExporte>("completo");
  const [erro, setErro] = useState<string | null>(null);

  const todas = linhasDoMapa({ turmas });
  const filtradas = linhasDoMapa({
    bloco: filtros.bloco ?? "",
    curso: filtros.curso ?? "",
    turmas,
  });
  const temFiltro = Boolean(filtros.bloco || filtros.curso || filtros.turno);
  const resumo = [
    filtros.bloco ? (blocos[filtros.bloco] ?? filtros.bloco) : "todos os blocos",
    filtros.curso || "todos os cursos",
    filtros.turno || "todos os turnos",
  ].join(", ");
  const escolhidas = escopo === "filtro" ? filtradas : todas;
  const arquivo = nomeDoArquivo({ formato, escopo, filtros });

  function confirmar() {
    const tabela = tabelaDoMapa({
      linhas: escolhidas,
      turno: (filtros.turno ?? "") as Turno | "",
    });
    if (formato === "csv") {
      baixarCsv(arquivo, csvDoMapa(tabela));
      onFechar();
      return;
    }
    const impresso = imprimirDocumento(
      htmlDoDocumento({
        titulo: `Salas · Turmas · ${semestre.anoLetivoTecnico}`,
        escopo: resumo.toUpperCase(),
        versao,
        geradaEm: dataDeHoje(),
        tabela,
      }),
    );
    if (!impresso) {
      setErro(
        "O navegador bloqueou a janela de impressão. Libere pop-ups para gerar o arquivo.",
      );
      return;
    }
    onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Exportar o mapa de salas</DialogTitle>
          <DialogDescription>
            Versão {versao} · semestre {semestre.atual} (ano letivo do técnico{" "}
            {semestre.anoLetivoTecnico})
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <fieldset className="grid gap-2">
            <legend className="text-[12.5px] text-muted-foreground">Formato</legend>
            <RadioGroup
              value={formato}
              onValueChange={(v) => setFormato(v as FormatoExporte)}
              className="grid gap-2"
            >
              {(
                [
                  { valor: "pdf", titulo: "PDF, no formato enviado à D.E" },
                  { valor: "csv", titulo: "Planilha" },
                ] as const
              ).map((opcao) => (
                <label
                  key={opcao.valor}
                  className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm has-[[aria-checked=true]]:border-primary has-[[aria-checked=true]]:bg-secondary/60"
                >
                  <RadioGroupItem value={opcao.valor} aria-label={opcao.titulo} />
                  <span>{opcao.titulo}</span>
                </label>
              ))}
            </RadioGroup>
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="text-[12.5px] text-muted-foreground">Conteúdo</legend>
            <RadioGroup
              value={escopo}
              onValueChange={(v) => setEscopo(v as EscopoExporte)}
              className="grid gap-2"
            >
              <label
                className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm has-[[aria-checked=true]]:border-primary has-[[aria-checked=true]]:bg-secondary/60"
              >
                <RadioGroupItem
                  value="completo"
                  aria-label={`Mapa completo, ${todas.length} salas, todos os blocos e turnos`}
                />
                <span>
                  Mapa completo ({todas.length} salas, todos os blocos e turnos)
                </span>
              </label>
              <label
                className={
                  temFiltro
                    ? "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm has-[[aria-checked=true]]:border-primary has-[[aria-checked=true]]:bg-secondary/60"
                    : "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm opacity-50"
                }
              >
                <RadioGroupItem
                  value="filtro"
                  disabled={!temFiltro}
                  aria-label={`Só o filtro atual, ${resumo}, ${filtradas.length} salas`}
                />
                <span>
                  {temFiltro
                    ? `Só o filtro atual (${resumo}, ${filtradas.length} salas)`
                    : "Só o filtro atual (nenhum filtro aplicado)"}
                </span>
              </label>
            </RadioGroup>
          </fieldset>

          <Notice tom="info">
            Arquivo: <b className="font-mono">{arquivo}</b>
          </Notice>

          {erro ? (
            <Notice tom="critico" titulo="Não deu para gerar o arquivo.">
              {erro}
            </Notice>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" onClick={confirmar}>
            <Download />
            Exportar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
