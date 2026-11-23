"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, TriangleAlert, Upload } from "lucide-react";

import { MetricCard } from "@/components/shared/metric-card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import {
  conferirLinhas,
  linhasValidas,
  lerPlanilha,
  planilhaModelo,
  type ConfigImportacao,
  type LinhaConferida,
  type LinhaPlanilha,
  type ResultadoDaGravacao,
} from "./spreadsheet";

export function ImportDialog<L>({
  cfg,
  onFechar,
  onGravado,
}: {
  cfg: ConfigImportacao<L>;
  onFechar: () => void;
  onGravado: (mensagem: string) => void;
}) {
  const [etapa, setEtapa] = useState<0 | 1>(0);
  const [arquivo, setArquivo] = useState("");
  const [linhas, setLinhas] = useState<LinhaPlanilha[] | null>(null);
  const [erro, setErro] = useState("");
  const [gravando, setGravando] = useState(false);
  const [erroGravacao, setErroGravacao] = useState("");
  /** Depois de uma gravação com linhas recusadas, o diálogo fica aberto para mostrar quais. */
  const [resumo, setResumo] = useState<Required<Pick<ResultadoDaGravacao, "mensagem" | "recusadas">> | null>(null);

  async function gravar() {
    setErroGravacao("");
    setGravando(true);
    let retorno: ResultadoDaGravacao | void;
    try {
      retorno = await cfg.gravar(validas, arquivo);
    } catch {
      setErroGravacao("Não foi possível gravar a planilha.");
      return;
    } finally {
      setGravando(false);
    }
    if (retorno?.erro) {
      setErroGravacao(retorno.erro);
      return;
    }
    const mensagem =
      retorno?.mensagem ?? `${validas.length} ${validas.length === 1 ? "linha gravada" : "linhas gravadas"}.`;
    if (retorno?.recusadas?.length) {
      setResumo({ mensagem, recusadas: retorno.recusadas });
      return;
    }
    onGravado(mensagem);
    onFechar();
  }

  function receber(arquivoRecebido: File | undefined) {
    if (!arquivoRecebido) return;
    if (!/\.csv$/i.test(arquivoRecebido.name)) {
      setErro("Envie um CSV (UTF-8). O modelo que esta tela baixa já vem nesse formato.");
      setLinhas(null);
      setArquivo(arquivoRecebido.name);
      return;
    }
    const leitor = new FileReader();
    leitor.onerror = () => setErro("Não foi possível abrir o arquivo.");
    leitor.onload = () => {
      const resultado = lerPlanilha(String(leitor.result ?? ""), cfg);
      if (resultado.erro) {
        setErro(resultado.erro);
        setLinhas(null);
      } else {
        setErro("");
        setLinhas(resultado.linhas!);
      }
      setArquivo(arquivoRecebido.name);
    };
    leitor.readAsText(arquivoRecebido, "utf-8");
  }

  function baixarModelo() {
    try {
      const url = URL.createObjectURL(
        new Blob([planilhaModelo(cfg)], { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = cfg.arquivoModelo;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setErro("O navegador bloqueou o download da planilha modelo.");
    }
  }

  const conferidas = etapa === 1 && linhas ? conferirLinhas(cfg, linhas) : [];
  const validas = linhasValidas(conferidas);
  const comProblema = conferidas.filter((c) => c.resultado.problema);

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{cfg.titulo}</DialogTitle>
          <DialogDescription>
            Nada é gravado antes da sua confirmação.
            {cfg.chave ? ` Uma linha com ${cfg.chave} que já existe atualiza o registro, sem duplicar.` : ""}
          </DialogDescription>
        </DialogHeader>

        {resumo ? (
          <div className="grid gap-4">
            <Notice tom="atencao" titulo={resumo.mensagem}>
              {resumo.recusadas.length === 1 ? "Uma linha não foi gravada:" : `${resumo.recusadas.length} linhas não foram gravadas:`}
            </Notice>
            <ul className="grid max-h-[240px] gap-1 overflow-auto rounded-xl border border-border px-4 py-3 text-[13px]">
              {resumo.recusadas.map((r, i) => (
                <li key={`${r.linha}-${i}`}>
                  <b>{r.linha}</b>
                  <span className="text-muted-foreground"> · {r.motivo}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : etapa === 0 ? (
          <div className="grid gap-4">
            <Notice tom="info" titulo="Use a planilha modelo">
              Ela traz os títulos das colunas e uma linha de exemplo. Aceita CSV em UTF-8,
              separado por vírgula ou ponto e vírgula.
            </Notice>

            <details className="rounded-xl border border-border px-4 py-3 text-[13px]">
              <summary className="cursor-pointer font-semibold">
                Colunas da planilha ({cfg.campos.length})
              </summary>
              <ul className="mt-2 grid gap-1 text-secondary-foreground">
                {cfg.campos.map((c) => (
                  <li key={c.chave}>
                    <b>{c.titulo}</b>
                    {c.obrigatorio ? " *" : " (opcional)"}
                    {c.instrucao ? `: ${c.instrucao}` : ""}
                  </li>
                ))}
              </ul>
            </details>

            <label
              htmlFor="import-arquivo"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                receber(e.dataTransfer.files[0]);
              }}
              className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-border px-6 py-8 text-center hover:bg-secondary/40"
            >
              <Upload className="size-6 text-muted-foreground" aria-hidden />
              <b>Arraste o CSV aqui</b>
              <span className="text-[13px] text-muted-foreground">
                {arquivo || "Nenhuma planilha selecionada"}
              </span>
              <input
                id="import-arquivo"
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => receber(e.target.files?.[0])}
              />
            </label>

            {erro ? (
              <Notice tom="critico" titulo="A planilha não pôde ser usada.">
                {erro}
              </Notice>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={baixarModelo}>
                <Download />
                Baixar planilha modelo
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setErro("");
                  setArquivo("exemplo-cargado.csv");
                  setLinhas(
                    cfg.exemplo.map((bruta, i) => ({
                      n: i + 2,
                      bruta: Object.fromEntries(
                        Object.entries(bruta).map(([chave, valor]) => [chave, String(valor ?? "")]),
                      ),
                    })),
                  );
                }}
              >
                Usar a planilha de exemplo
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <MetricCard
                icone={FileSpreadsheet}
                valor={conferidas.filter((c) => c.resultado.acao === "inclui").length}
                rotulo="serão incluídas"
                assunto="linhas novas"
                explicacao="Registro que ainda não existe no cadastro e passa a existir."
              />
              <MetricCard
                icone={FileSpreadsheet}
                valor={conferidas.filter((c) => c.resultado.acao === "atualiza").length}
                rotulo="atualizam o que já existe"
                assunto="linhas que atualizam"
                explicacao="A chave da linha já está cadastrada: a linha escreve por cima, sem duplicar."
              />
              <MetricCard
                icone={TriangleAlert}
                valor={comProblema.length}
                rotulo="linhas com problema"
                assunto="linhas com problema"
                explicacao="Estas não são gravadas. Corrija na planilha e importe de novo."
                tom={comProblema.length ? "alerta" : "neutro"}
              />
            </div>

            {cfg.resumo && validas.length ? (
              <ul className="grid gap-1 rounded-xl border border-info-border bg-info-bg px-4 py-3 text-[13px] text-info">
                {cfg.resumo(validas).map((frase) => (
                  <li key={frase}>{frase}</li>
                ))}
              </ul>
            ) : null}

            {comProblema.length ? (
              <Notice tom="atencao" titulo="As linhas com problema não serão gravadas.">
                Confirme só as linhas válidas, ou corrija a planilha e traga de novo.
              </Notice>
            ) : null}

            <div className="max-h-[320px] overflow-auto rounded-xl border border-border">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-[64px]">Linha</TableHead>
                    {cfg.colunas.map((c) => (
                      <TableHead key={c}>{c}</TableHead>
                    ))}
                    <TableHead>Resultado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {conferidas.map((c) => (
                    <LinhaPreview key={c.n} cfg={cfg} conferida={c} />
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {erroGravacao ? (
          <Notice tom="critico" titulo="Não deu para gravar.">
            {erroGravacao}
          </Notice>
        ) : null}

        <DialogFooter>
          {resumo ? (
            <Button
              type="button"
              onClick={() => {
                onGravado(resumo.mensagem);
                onFechar();
              }}
            >
              Fechar
            </Button>
          ) : etapa === 0 ? (
            <>
              <Button type="button" variant="outline" onClick={onFechar}>
                Cancelar
              </Button>
              <Button type="button" disabled={!linhas} onClick={() => setEtapa(1)}>
                Validar planilha
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => setEtapa(0)}>
                Trocar planilha
              </Button>
              <Button
                type="button"
                disabled={!validas.length || gravando}
                onClick={gravar}
              >
                Gravar {validas.length} {validas.length === 1 ? "linha válida" : "linhas válidas"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LinhaPreview<L>({
  cfg,
  conferida,
}: {
  cfg: ConfigImportacao<L>;
  conferida: LinhaConferida<L>;
}) {
  const { resultado } = conferida;
  return (
    <TableRow className={resultado.problema ? "bg-destructive-bg/60" : undefined}>
      <TableCell className="tabular-nums text-muted-foreground">{conferida.n}</TableCell>
      {cfg.celulas(conferida.linha).map((celula, i) => (
        <TableCell key={`${conferida.n}-${i}`}>{celula}</TableCell>
      ))}
      <TableCell>
        {resultado.problema ? (
          <span className="text-[13px] font-semibold text-destructive">{resultado.problema}</span>
        ) : (
          <span className="text-[13px]">
            {resultado.acao === "atualiza" ? "Atualiza o que existe" : "Será incluída"}
            {resultado.nota ? (
              <span className="ml-1 text-muted-foreground">· {resultado.nota}</span>
            ) : null}
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}
