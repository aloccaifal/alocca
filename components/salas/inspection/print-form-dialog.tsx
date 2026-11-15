"use client";

import { useState } from "react";
import { Printer } from "lucide-react";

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

import { useBlocos, useCatalogo, useSalas } from "../registry/registry-store";
import { SEMESTRE_DE_TRABALHO } from "../semesters/semester-data";

/**
 * O formulário de vistoria em papel: uma folha por bloco, salas agrupadas por
 * andar, uma linha para as cadeiras e uma para cada item do catálogo, com o que a
 * última vistoria mediu entre parênteses. É o caminho de quem percorre o campus
 * com prancha em vez de tablet — por isso ele sai impresso, não preenchido aqui.
 */
export function PrintFormButton() {
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setAberto(true)}>
        <Printer />
        Formulário para impressão
      </Button>
      {aberto ? <PrintFormDialog onFechar={() => setAberto(false)} /> : null}
    </>
  );
}

function PrintFormDialog({ onFechar }: { onFechar: () => void }) {
  const salas = useSalas();
  const blocos = useBlocos();
  const catalogo = useCatalogo();
  const siglas = Object.keys(blocos);
  const [bloco, setBloco] = useState(siglas[0] ?? "");

  const itens = catalogo.filter((i) => i.ativo).map((i) => i.nome);
  const doBloco = salas
    .filter((s) => s.bloco === bloco && s.situacao === "Ativa")
    .sort((a, b) => (a.codigo < b.codigo ? -1 : 1));
  const andares: string[] = [];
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
          data-print-form
          className="grid gap-4 overflow-y-auto rounded-xl border border-border bg-card p-6 text-[12.5px] text-foreground"
        >
          <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-foreground pb-2">
            <div>
              <b className="text-[15px]">
                Formulário de vistoria · {blocos[bloco] ?? bloco}
              </b>
              <p className="text-muted-foreground">
                Semestre {SEMESTRE_DE_TRABALHO} · IFAL Campus Maceió · D.A.A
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
                {andar}
              </h3>
              {doBloco
                .filter((s) => s.andar === andar)
                .map((sala) => (
                  <table key={sala.codigo} className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-border text-left">
                        <th className="w-[34%] py-1 font-mono font-semibold">
                          {sala.codigo}
                          {sala.tipo === "Laboratório" ? " · laboratório" : ""}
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
                            ({sala.cadeiras ?? "sem registro"})
                          </span>
                        </td>
                        <td />
                        <td />
                        <td />
                        <td />
                      </tr>
                      {itens.map((nome) => {
                        const medida = sala.medicao[nome];
                        return (
                          <tr key={nome} className="border-b border-border">
                            <td className="py-1.5">
                              {nome}{" "}
                              <span className="text-muted-foreground">
                                (
                                {medida
                                  ? `${medida.total}${medida.problema ? `, com problema ${medida.problema}` : ""}`
                                  : "não tinha"}
                                )
                              </span>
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

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Fechar
          </Button>
          <Button type="button" onClick={() => window.print()}>
            <Printer />
            Imprimir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
