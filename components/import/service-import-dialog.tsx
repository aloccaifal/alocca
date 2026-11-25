"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { importacao } from "@aloca/contracts";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Resultado } from "@/lib/server/resultado";

import { Recusa, useGravacao } from "../classes/class-data-dialogs";

export type AcoesDaImportacao = {
  previa: (dados: FormData) => Promise<Resultado<importacao.PreviaDaImportacao>>;
  importar: (dados: FormData) => Promise<Resultado<importacao.ResultadoDaImportacao>>;
};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function totaisDaPrevia(t: importacao.PreviaDaImportacao["totais"]): string {
  return [
    plural(t.inclui, "será incluída", "serão incluídas"),
    plural(t.atualiza, "atualiza", "atualizam"),
    `${t.sem_mudanca} sem mudança`,
    `${t.com_problema} com problema`,
  ].join(" · ");
}

/**
 * A importação por planilha modelo, pelo serviço (UC46; RF088 a RF096): a planilha modelo do cadastro,
 * a prévia linha por linha e a gravação só do que a prévia mostrou sem problema (RN43). Uma linha cuja
 * chave já existe atualiza o registro, sem duplicar (RN44).
 */
export function ServiceImportDialog({
  cadastro,
  semestreId,
  acoes,
  onFechar,
}: {
  cadastro: importacao.CadastroImportavel;
  /** O semestre, nos cadastros que são de um semestre (dias sem aula, usos fixos). */
  semestreId?: number;
  acoes: AcoesDaImportacao;
  onFechar: () => void;
}) {
  const { gravando, recusa, gravar } = useGravacao();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<importacao.PreviaDaImportacao | null>(null);
  const [resultado, setResultado] = useState<importacao.ResultadoDaImportacao | null>(null);

  const rotulo = importacao.ROTULO_DO_CADASTRO[cadastro];
  const titulo = `Importar ${rotulo.charAt(0).toLowerCase()}${rotulo.slice(1)}`;
  const modelo = `/api/planilhas-modelo/${cadastro}${semestreId ? `?semestre=${semestreId}` : ""}`;
  const aGravar = previa?.linhas.filter((l) => l.acao === "inclui" || l.acao === "atualiza") ?? [];

  function formulario(): FormData {
    const dados = new FormData();
    dados.set("cadastro", cadastro);
    if (semestreId) dados.set("semestreId", String(semestreId));
    if (arquivo) dados.set("arquivo", arquivo);
    return dados;
  }

  async function validar() {
    if (!arquivo) return;
    const r = await gravar(() => acoes.previa(formulario()));
    if (r.ok) setPrevia(r.dados);
  }

  async function gravarLinhas() {
    if (!previa) return;
    const dados = formulario();
    dados.set("assinatura", previa.assinatura);
    for (const l of aGravar) dados.append("linha", String(l.linha));
    const r = await gravar(() => acoes.importar(dados));
    if (r.ok) setResultado(r.dados);
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>
            Use a planilha modelo: ela traz uma aba de instruções e a aba Dados, com os títulos das colunas e uma linha de exemplo.
            Aceita XLSX ou CSV em UTF-8.
          </DialogDescription>
        </DialogHeader>

        {resultado ? (
          <div className="grid gap-3">
            <Notice tom="ok" titulo="A planilha foi gravada.">
              {`${plural(resultado.totais.inclui, "incluída", "incluídas")} · ${plural(resultado.totais.atualiza, "atualizada", "atualizadas")}.`}
            </Notice>
            {resultado.recusadas.length ? (
              <Notice tom="atencao" titulo="Linhas que ficaram de fora">
                <ul className="grid gap-0.5">
                  {resultado.recusadas.map((r) => (
                    <li key={r.linha}>
                      Linha {r.linha}: {r.problema}
                    </li>
                  ))}
                </ul>
              </Notice>
            ) : null}
            {resultado.senhas.length ? (
              <Notice tom="info" titulo="Senhas das contas novas: entregue a cada pessoa, que a troca no Perfil.">
                <ul className="grid gap-0.5 font-mono text-[13px]">
                  {resultado.senhas.map((s) => (
                    <li key={s.login}>
                      {s.login} · {s.senha}
                    </li>
                  ))}
                </ul>
              </Notice>
            ) : null}
          </div>
        ) : previa ? (
          <div className="grid gap-3">
            <p className="text-sm text-muted-foreground">{totaisDaPrevia(previa.totais)}</p>
            <div className="max-h-[50vh] overflow-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-[64px]">Linha</TableHead>
                    {previa.colunas.map((c) => (
                      <TableHead key={c.chave}>{c.titulo}</TableHead>
                    ))}
                    <TableHead>Resultado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previa.linhas.map((l) => (
                    <TableRow key={l.linha}>
                      <TableCell className="tabular-nums text-muted-foreground">{l.linha}</TableCell>
                      {previa.colunas.map((c) => (
                        <TableCell key={c.chave}>{l.valores[c.chave] ?? ""}</TableCell>
                      ))}
                      <TableCell>
                        {l.problema ? (
                          <span className="text-destructive">{l.problema}</span>
                        ) : (
                          <span className="grid">
                            <span>{l.acao ? importacao.ROTULO_DA_ACAO_DA_LINHA[l.acao] : ""}</span>
                            {l.nota ? <span className="text-xs text-muted-foreground">{l.nota}</span> : null}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {previa.totais.com_problema ? (
              <p className="text-[12.5px] text-muted-foreground">
                O que está certo entra; o que tem problema continua na planilha, para corrigir e importar de novo.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="grid gap-4">
            <Button asChild variant="outline" size="sm" className="justify-self-start">
              <a href={modelo} download>
                <Download />
                Baixar planilha modelo
              </a>
            </Button>
            <div className="grid gap-1.5">
              <Label htmlFor="planilha-arquivo">Planilha</Label>
              <Input
                id="planilha-arquivo"
                type="file"
                accept=".xlsx,.csv"
                onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
              />
            </div>
          </div>
        )}

        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            {resultado ? "Fechar" : "Cancelar"}
          </Button>
          {resultado ? null : previa ? (
            <>
              <Button type="button" variant="outline" disabled={gravando} onClick={() => setPrevia(null)}>
                Outra planilha
              </Button>
              <Button type="button" disabled={gravando || aGravar.length === 0} onClick={() => void gravarLinhas()}>
                Gravar {plural(aGravar.length, "linha", "linhas")}
              </Button>
            </>
          ) : (
            <Button type="button" disabled={gravando || !arquivo} onClick={() => void validar()}>
              Validar planilha
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
