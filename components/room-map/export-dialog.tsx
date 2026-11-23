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
import type { Resultado } from "@/lib/server/resultado";

import {
  abrirJanelaDeImpressao,
  baixarCsv,
  csvDoMapa,
  htmlDoDocumento,
  imprimirNaJanela,
  nomeDoArquivo,
  tabelaDoMapa,
  type EscopoExporte,
  type FiltrosMapa,
  type FormatoExporte,
} from "./export-logic";
import { escopoDoMapa, linhasDoMapaDoBanco, type MapaDoBanco } from "./map-view";

function dataDeHoje(): string {
  return new Date().toLocaleDateString("pt-BR");
}

const OPCAO =
  "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm has-[[aria-checked=true]]:border-primary has-[[aria-checked=true]]:bg-secondary/60";

/**
 * Exporta o mapa como a D.E o recebe. O texto das células vem do serviço. O mapa da tela é o do filtro;
 * o completo, com filtro aplicado, vem do servidor na hora de exportar (`obterMapa`).
 */
export function ExportarMapaDialog({
  mapa,
  filtros,
  versao,
  obterMapa,
  onFechar,
}: {
  /** O mapa que a tela mostra, com os filtros aplicados. */
  mapa: MapaDoBanco;
  /** Os filtros pelo nome, para o nome do arquivo e o texto do escopo. */
  filtros: FiltrosMapa;
  /** A última versão divulgada; `null` sem versão. */
  versao: number | null;
  /** O mapa sem filtro: o serviço o lê; só se pede quando há filtro e o conteúdo é o completo. */
  obterMapa: () => Promise<Resultado<MapaDoBanco>>;
  onFechar: () => void;
}) {
  const [formato, setFormato] = useState<FormatoExporte>("pdf");
  const [escopo, setEscopo] = useState<EscopoExporte>("completo");
  const [erro, setErro] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);
  // Cada exportação tem um número; sair do diálogo (Cancelar, fechar ou desmontar) invalida a que
  // está no ar, e ela não gera arquivo nem fecha o diálogo que abrir em seguida.
  const operacao = useRef(0);
  const janelaReservada = useRef<Window | null>(null);
  useEffect(
    () => () => {
      operacao.current += 1;
      janelaReservada.current?.close();
    },
    [],
  );

  function sair() {
    operacao.current += 1;
    janelaReservada.current?.close();
    janelaReservada.current = null;
    onFechar();
  }

  const temFiltro = Boolean(filtros.bloco || filtros.curso || filtros.turno);
  const salasDoFiltro = linhasDoMapaDoBanco(mapa).length;
  const resumo = escopoDoMapa(filtros).replaceAll(" · ", ", ");
  const arquivo = nomeDoArquivo({ formato, escopo, filtros, semestre: mapa.semestre.codigo });

  async function confirmar() {
    setErro(null);
    const minha = ++operacao.current;
    // O PDF imprime numa janela, e o navegador só a deixa abrir logo depois do clique: abre-se já,
    // antes de esperar o mapa completo, e se preenche depois.
    let janela: Window | null = null;
    if (formato === "pdf") {
      janela = abrirJanelaDeImpressao();
      if (!janela) {
        setErro("O navegador bloqueou a janela de impressão. Libere pop-ups para gerar o arquivo.");
        return;
      }
      janelaReservada.current = janela;
    }
    const desistir = () => {
      janela?.close();
      if (janelaReservada.current === janela) janelaReservada.current = null;
    };

    setGerando(true);
    try {
      let escolhido = mapa;
      // O mapa completo com filtro aplicado: o da tela é só o recorte, então o servidor dá o inteiro.
      if (escopo === "completo" && temFiltro) {
        const resultado = await obterMapa();
        if (minha !== operacao.current) return;
        if (!resultado.ok) {
          desistir();
          setErro(resultado.motivo);
          return;
        }
        escolhido = resultado.dados;
      }
      const porTurno = escopo === "filtro" && Boolean(filtros.turno);
      const tabela = tabelaDoMapa({ linhas: linhasDoMapaDoBanco(escolhido), turnos: escolhido.turnos, porTurno });

      if (janela) {
        imprimirNaJanela(
          janela,
          htmlDoDocumento({
            titulo: escolhido.titulo,
            escopo: (escopo === "filtro" ? resumo : "todos os blocos, todos os cursos, todos os turnos").toUpperCase(),
            versao,
            geradaEm: dataDeHoje(),
            tabela,
          }),
        );
        janelaReservada.current = null;
      } else {
        baixarCsv(arquivo, csvDoMapa(tabela));
      }
      onFechar();
    } catch (falha) {
      console.error(falha);
      if (minha !== operacao.current) return;
      desistir();
      setErro("Falha ao gerar o arquivo.");
    } finally {
      if (minha === operacao.current) setGerando(false);
    }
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
              {(
                [
                  { valor: "pdf", titulo: "PDF, no formato enviado à D.E" },
                  { valor: "csv", titulo: "Planilha" },
                ] as const
              ).map((opcao) => (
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
            Exportar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
