"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";

import type { alocacao } from "@aloca/contracts";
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
import type { Resultado } from "@/lib/server/resultado";

import { Recusa, useGravacao } from "./class-data-dialogs";

export type AlterarLimiteDaSobra = (e: alocacao.AlterarLimiteDaSobra) => Promise<Resultado<alocacao.LimiteDaSobra>>;

export const explicacaoDoLimiteDaSobra =
  "A turma tem sobra de cadeiras quando a quantidade de alunos considerada fica abaixo deste percentual da capacidade da sala de referência. O limite vale para todo o sistema: Turmas, Pendências, Início e Uso e aproveitamento.";

/** A sala do exemplo do diálogo: a do critério do RF052. */
const CADEIRAS_DO_EXEMPLO = 60;

const percentualValido = (texto: string) => /^\d+$/.test(texto) && Number(texto) >= 10 && Number(texto) <= 90;

/** Até quantos alunos a turma tem sobra na sala do exemplo: abaixo do percentual da capacidade. */
const ateQuantosAlunos = (percentual: number) => Math.ceil((percentual * CADEIRAS_DO_EXEMPLO) / 100) - 1;

/**
 * O limite da sobra de cadeiras (RF052): quem altera a alocação muda o percentual; quem só
 * consulta vê o valor.
 */
export function LimiteDaSobra({
  percentual,
  podeAlterar,
  alterar,
}: {
  percentual: number;
  podeAlterar: boolean;
  alterar: AlterarLimiteDaSobra;
}) {
  const [aberto, setAberto] = useState(false);

  if (!podeAlterar)
    return (
      <span className="text-[13px] text-muted-foreground">
        Sobra de cadeiras: abaixo de {percentual}% da capacidade
      </span>
    );

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setAberto(true)}>
        <SlidersHorizontal />
        Limite da sobra de cadeiras: {percentual}%
      </Button>
      {aberto ? <LimiteDaSobraDialog percentual={percentual} alterar={alterar} onFechar={() => setAberto(false)} /> : null}
    </>
  );
}

function LimiteDaSobraDialog({
  percentual,
  alterar,
  onFechar,
}: {
  percentual: number;
  alterar: AlterarLimiteDaSobra;
  onFechar: () => void;
}) {
  const [valor, setValor] = useState(String(percentual));
  const { gravando, recusa, gravar } = useGravacao();
  const valido = percentualValido(valor);

  async function salvar() {
    const resultado = await gravar(() => alterar({ percentual: Number(valor) }));
    if (resultado.ok) onFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Limite da sobra de cadeiras</DialogTitle>
          <DialogDescription>{explicacaoDoLimiteDaSobra}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-1.5">
          <Label htmlFor="limite-sobra">Percentual da capacidade</Label>
          <div className="flex items-center gap-2">
            <Input
              id="limite-sobra"
              type="number"
              min={10}
              max={90}
              step={1}
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              className="w-[110px]"
            />
            <span className="text-sm text-muted-foreground">%</span>
          </div>
          {valido ? (
            <span className="text-xs text-muted-foreground">
              Com {valor}%, a turma de até {ateQuantosAlunos(Number(valor))} alunos numa sala de {CADEIRAS_DO_EXEMPLO} cadeiras tem
              sobra de cadeiras.
            </span>
          ) : (
            <span className="text-xs text-destructive">Use um número inteiro de 10 a 90.</span>
          )}
        </div>

        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" disabled={!valido || Number(valor) === percentual || gravando} onClick={salvar}>
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
