"use client";

import { useEffect, useRef, useState } from "react";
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

import { baixarDocumento } from "../shared/download";
import { nomeDoArquivo, urlDoMapa, type EscopoExporte, type FiltrosMapa, type FormatoExporte } from "./export-logic";
import { escopoDoMapa, type FiltrosDaUrl, linhasDoMapaDoBanco, type MapaDoBanco } from "./map-view";

const OPCAO =
  "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm has-[[aria-checked=true]]:border-primary has-[[aria-checked=true]]:bg-secondary/60";

const FORMATOS: { valor: FormatoExporte; titulo: string }[] = [
  { valor: "pdf", titulo: "PDF, no formato enviado à D.E" },
  { valor: "xlsx", titulo: "Planilha (XLSX)" },
  { valor: "csv", titulo: "CSV" },
];

/**
 * Exporta o mapa como a D.E o recebe. O servidor gera o arquivo do semestre da tela (A6): o PDF pelo
 * Gotenberg, com o leiaute do D.A.A, e a planilha em XLSX ou CSV, com os mesmos filtros da tela.
 */
export function ExportarMapaDialog({
  mapa,
  filtros,
  filtrosDaUrl,
  versao,
  onFechar,
}: {
  /** O mapa que a tela mostra, com os filtros aplicados. */
  mapa: MapaDoBanco;
  /** Os filtros pelo nome, para o nome do arquivo e o texto do escopo. */
  filtros: FiltrosMapa;
  /** Os mesmos filtros, pelos ids do banco, para pedir o arquivo ao servidor. */
  filtrosDaUrl: FiltrosDaUrl;
  /** A última versão divulgada; `null` sem versão. */
  versao: number | null;
  onFechar: () => void;
}) {
  const [formato, setFormato] = useState<FormatoExporte>("pdf");
  const [escopo, setEscopo] = useState<EscopoExporte>("completo");
  const [erro, setErro] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);
  // Sair do diálogo enquanto o arquivo vem invalida o pedido: ele não fecha o diálogo seguinte.
  const operacao = useRef(0);
  useEffect(
    () => () => {
      operacao.current += 1;
    },
    [],
  );

  function sair() {
    operacao.current += 1;
    onFechar();
  }

  const temFiltro = Boolean(filtros.bloco || filtros.curso || filtros.turno);
  const salasDoFiltro = linhasDoMapaDoBanco(mapa).length;
  const resumo = escopoDoMapa(filtros).replaceAll(" · ", ", ");
  const arquivo = nomeDoArquivo({ formato, escopo, filtros, semestre: mapa.semestre.codigo });

  async function confirmar() {
    setErro(null);
    const minha = ++operacao.current;
    setGerando(true);
    // Cancelado enquanto o arquivo vinha, ele não baixa.
    const motivo = await baixarDocumento(urlDoMapa(formato, escopo === "filtro" ? filtrosDaUrl : {}), arquivo, () => minha === operacao.current);
    if (minha !== operacao.current) return;
    setGerando(false);
    if (motivo) setErro(motivo);
    else onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && sair()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Exportar o mapa de salas</DialogTitle>
          <DialogDescription>
            {versao === null ? "Sem versão divulgada" : `Versão ${versao}`} · semestre {mapa.semestre.codigo}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <fieldset className="grid gap-2">
            <legend className="text-[12.5px] text-muted-foreground">Formato</legend>
            <RadioGroup value={formato} onValueChange={(v) => setFormato(v as FormatoExporte)} className="grid gap-2">
              {FORMATOS.map((opcao) => (
                <label key={opcao.valor} className={OPCAO}>
                  <RadioGroupItem value={opcao.valor} aria-label={opcao.titulo} />
                  <span>{opcao.titulo}</span>
                </label>
              ))}
            </RadioGroup>
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="text-[12.5px] text-muted-foreground">Conteúdo</legend>
            <RadioGroup value={escopo} onValueChange={(v) => setEscopo(v as EscopoExporte)} className="grid gap-2">
              <label className={OPCAO}>
                <RadioGroupItem value="completo" aria-label="Mapa completo, todos os blocos e turnos" />
                <span>Mapa completo (todos os blocos e turnos)</span>
              </label>
              <label className={temFiltro ? OPCAO : "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm opacity-50"}>
                <RadioGroupItem
                  value="filtro"
                  disabled={!temFiltro}
                  aria-label={`Só o filtro atual, ${resumo}, ${salasDoFiltro} salas`}
                />
                <span>
                  {temFiltro
                    ? `Só o filtro atual (${resumo}, ${salasDoFiltro} salas)`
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
          <Button type="button" variant="outline" onClick={sair}>
            Cancelar
          </Button>
          <Button type="button" disabled={gerando} onClick={confirmar}>
            <Download />
            {gerando ? "Gerando…" : "Exportar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
