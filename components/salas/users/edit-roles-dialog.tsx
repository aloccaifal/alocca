"use client";

import { useState } from "react";

import { Notice } from "@/components/salas/notice";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

import { type Papel, type Usuario } from "./user-data";

/**
 * Os papéis de uma conta. Marca e desmarca; a conta soma o que os papéis
 * permitem. Ninguém fica sem papel — sem papel não há o que somar, e a pessoa
 * entraria no sistema para não ver nada.
 */
export function EditRolesDialog({
  usuario,
  papeis,
  onSalvar,
  onFechar,
}: {
  usuario: Usuario;
  papeis: Papel[];
  /** Devolve `null` quando gravou, ou o motivo que fica na tela. */
  onSalvar: (papeis: string[], ativo: boolean) => string | null;
  onFechar: () => void;
}) {
  const [marcados, setMarcados] = useState<string[]>(usuario.papeis);
  const [ativo, setAtivo] = useState(usuario.ativo);
  const [erro, setErro] = useState<string | null>(null);

  function alternar(nome: string, marcado: boolean) {
    setMarcados((atual) =>
      marcado ? [...new Set([...atual, nome])] : atual.filter((p) => p !== nome),
    );
  }

  function salvar() {
    const motivo = onSalvar(marcados, ativo);
    if (motivo) setErro(motivo);
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Papéis de {usuario.nome}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-2.5">
          {papeis.map((p) => {
            const marcado = marcados.includes(p.nome);
            return (
              <Label
                key={p.nome}
                htmlFor={`papel-${p.nome}`}
                className="flex items-start gap-2.5 font-normal"
              >
                <Checkbox
                  id={`papel-${p.nome}`}
                  checked={marcado}
                  onCheckedChange={(v) => alternar(p.nome, v === true)}
                  className="mt-0.5"
                />
                <span className="flex flex-col">
                  <b className="text-sm font-semibold text-foreground">{p.nome}</b>
                  <span className="text-[12.5px] text-muted-foreground">
                    {p.descricao}
                  </span>
                </span>
              </Label>
            );
          })}

          <Separator className="my-1" />

          <Label
            htmlFor="usuario-ativo"
            className="flex items-center gap-2.5 font-normal"
          >
            <Checkbox
              id="usuario-ativo"
              checked={ativo}
              onCheckedChange={(v) => setAtivo(v === true)}
            />
            Usuário ativo
          </Label>

          {erro ? (
            <Notice tom="critico" titulo="Não deu para gravar.">
              {erro}
            </Notice>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" onClick={salvar}>
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
