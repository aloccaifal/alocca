"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Printer } from "lucide-react";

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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import type { cadastros } from "@aloca/contracts";

import { baixarDocumento } from "../shared/download";

type DadosDoFormulario = {
  /** O código do semestre da tela, que a página lê do banco. */
  semestre: string;
  /** As salas ativas do cadastro. */
  salas: cadastros.SalaDaLista[];
  blocos: { id: number; sigla: string; nome: string }[];
  /** Os nomes dos itens que estão no formulário, na ordem do catálogo. */
  itens: string[];
};

/** O formulário de vistoria para imprimir, bloco por bloco, com os dados do banco. */
export function PrintFormButton(dados: DadosDoFormulario) {
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setAberto(true)}>
        <Printer />
        Formulário para impressão
      </Button>
      {aberto ? <PrintFormDialog {...dados} onFechar={() => setAberto(false)} /> : null}
    </>
  );
}

function PrintFormDialog({ semestre, salas, blocos: blocosDoBanco, itens, onFechar }: DadosDoFormulario & { onFechar: () => void }) {
  const blocos = Object.fromEntries(blocosDoBanco.map((b) => [b.sigla, b.nome]));
  const siglas = blocosDoBanco.filter((b) => salas.some((s) => s.bloco.id === b.id)).map((b) => b.sigla);
  const [bloco, setBloco] = useState(siglas[0] ?? "");
  const [baixando, setBaixando] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);
  // Fechado o diálogo enquanto o PDF vinha, ele não baixa. A montagem volta a ref para true: em
  // desenvolvimento, o Strict Mode monta, desmonta e monta de novo, e ela ficaria false.
  const aberto = useRef(true);
  useEffect(() => {
    aberto.current = true;
    return () => {
      aberto.current = false;
    };
  }, []);

  // O PDF sai do servidor, pelo Gotenberg (A6), com o mesmo conteúdo da prévia.
  async function baixar() {
    const blocoId = blocosDoBanco.find((b) => b.sigla === bloco)?.id;
    if (blocoId === undefined) return;
    setBaixando(true);
    const motivo = await baixarDocumento(
      `/api/documentos/vistoria?bloco=${blocoId}`,
      `formulario_vistoria_${bloco.toLowerCase()}_${semestre}.pdf`,
      () => aberto.current,
    );
    if (!aberto.current) return;
    setRecusa(motivo);
    setBaixando(false);
  }

  const doBloco = salas
    .filter((s) => s.bloco.sigla === bloco)
    .sort((a, b) => (a.codigo < b.codigo ? -1 : 1));
  const andares: number[] = [];
  doBloco.forEach((s) => {
    if (!andares.includes(s.andar)) andares.push(s.andar);
  });

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            Formulário de vistoria {blocos[bloco] ? `do ${blocos[bloco]}` : ""}
          </DialogTitle>
          <DialogDescription>
            {doBloco.length} {doBloco.length === 1 ? "sala" : "salas"}, por
            andar, com os {itens.length}{" "}
            {itens.length === 1 ? "item do catálogo" : "itens do catálogo"}. Sai
            em preto e branco, para imprimir e preencher à mão.
          </DialogDescription>
        </DialogHeader>

        <div className="w-[240px]">
          <Select value={bloco} onValueChange={setBloco}>
            <SelectTrigger aria-label="Bloco do formulário">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {siglas.map((sigla) => (
                <SelectItem key={sigla} value={sigla}>
                  {blocos[sigla]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div
          className="grid gap-4 overflow-y-auto rounded-xl border border-border bg-card p-6 text-[12.5px] text-foreground"
        >
          <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-foreground pb-2">
            <div>
              <b className="text-[15px]">
                Formulário de vistoria · {blocos[bloco] ?? bloco}
              </b>
              <p className="text-muted-foreground">
                Semestre {semestre} · IFAL Campus Maceió · D.A.A
              </p>
            </div>
            <span className="text-muted-foreground">
              Responsável: ______________ · Data: ____/____/______
            </span>
          </div>

          <p className="text-muted-foreground">
            Para cada item, anote o total presente, as unidades com problema e
            as não verificadas. Entre parênteses, o valor da vistoria anterior.
          </p>

          {andares.map((andar) => (
            <section key={andar} className="grid gap-3">
              <h3 className="text-[13px] font-semibold uppercase tracking-wide">
                {andar === 0 ? "Térreo" : `${andar}º andar`}
              </h3>
              {doBloco
                .filter((s) => s.andar === andar)
                .map((sala) => (
                  <table key={sala.codigo} className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-border text-left">
                        <th className="w-[34%] py-1 font-mono font-semibold">
                          {sala.codigo}
                          {sala.tipo === "laboratorio" ? " · laboratório" : ""}
                        </th>
                        <th className="py-1 font-medium">Total presente</th>
                        <th className="py-1 font-medium">Com problema</th>
                        <th className="py-1 font-medium">Não verificado</th>
                        <th className="py-1 font-medium">
                          Problema encontrado
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-border">
                        <td className="py-1.5">
                          Cadeiras{" "}
                          <span className="text-muted-foreground">
                            ({sala.capacidade ?? "sem registro"})
                          </span>
                        </td>
                        <td />
                        <td />
                        <td />
                        <td />
                      </tr>
                      {itens.map((nome) => {
                        const comDefeito = sala.defeitos.includes(nome);
                        return (
                          <tr key={nome} className="border-b border-border">
                            <td className="py-1.5">
                              {nome}
                              {comDefeito ? <span className="text-muted-foreground"> (com defeito na última vistoria)</span> : null}
                            </td>
                            <td />
                            <td />
                            <td />
                            <td />
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ))}
            </section>
          ))}

          {doBloco.length === 0 ? (
            <p className="text-muted-foreground">
              Nenhuma sala ativa neste bloco.
            </p>
          ) : null}
        </div>

        {recusa ? (
          <Notice tom="critico" titulo="Não deu para gerar o PDF.">
            {recusa}
          </Notice>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Fechar
          </Button>
          <Button type="button" disabled={baixando || doBloco.length === 0} onClick={() => void baixar()}>
            <Download />
            {baixando ? "Gerando…" : "Baixar PDF"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
