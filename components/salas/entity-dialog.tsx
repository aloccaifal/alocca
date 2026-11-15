"use client";

import { useState } from "react";

import { Notice } from "@/components/salas/notice";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type CampoFormulario = {
  id: string
  rotulo: string
  tipo?: "texto" | "numero" | "select"
  valor?: string
  opcoes?: { valor: string; rotulo: string }[]
  /** Campo que pode ficar vazio — o rótulo diz, e a validação não reclama. */
  opcional?: boolean
  /** Campo mostrado e não editável: o código que identifica o registro. */
  bloqueado?: boolean
  dica?: string
  ajuda?: string
}

/**
 * Formulário de cadastro igual para todas as entidades: campos descritos, um
 * botão de salvar que só grava quando o cadastro aceita, e o motivo da recusa
 * escrito na tela — a pessoa corrige sem fechar e abrir de novo.
 *
 * `onSalvar` devolve `null` quando gravou — aí a caixa fecha — ou a frase que
 * explica o que falta, e ela fica na tela.
 */
export function EntityDialog({
  titulo,
  descricao,
  campos,
  botao = "Salvar",
  onSalvar,
  onFechar,
  children,
}: {
  titulo: string
  descricao?: string
  campos: CampoFormulario[]
  botao?: string
  onSalvar: (valores: Record<string, string>) => string | null
  onFechar: () => void
  children?: React.ReactNode
}) {
  const [valores, setValores] = useState<Record<string, string>>(() =>
    Object.fromEntries(campos.map((c) => [c.id, c.valor ?? ""])),
  )
  const [erro, setErro] = useState<string | null>(null)

  function salvar() {
    const falta = campos.find((c) => !c.opcional && !c.bloqueado && !valores[c.id]?.trim())
    if (falta) {
      setErro(`Preencha ${falta.rotulo.toLowerCase()}.`)
      return
    }
    const motivo = onSalvar(valores)
    if (motivo) setErro(motivo)
    else onFechar()
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          {descricao ? <DialogDescription>{descricao}</DialogDescription> : null}
        </DialogHeader>

        <div className="grid gap-4">
          {campos.map((campo) => (
            <div key={campo.id} className="grid gap-1.5">
              <Label htmlFor={`cad-${campo.id}`} className="text-[12.5px]">
                {campo.rotulo}
                {campo.opcional ? (
                  <span className="ml-1 font-normal text-muted-foreground">(opcional)</span>
                ) : null}
              </Label>
              {campo.tipo === "select" ? (
                <Select
                  value={valores[campo.id]}
                  onValueChange={(v) => setValores((atual) => ({ ...atual, [campo.id]: v }))}
                  disabled={campo.bloqueado}
                >
                  <SelectTrigger id={`cad-${campo.id}`} className="w-full">
                    <SelectValue placeholder={campo.dica} />
                  </SelectTrigger>
                  <SelectContent>
                    {(campo.opcoes ?? []).map((opcao) => (
                      <SelectItem key={opcao.valor || "_nenhum"} value={opcao.valor}>
                        {opcao.rotulo}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id={`cad-${campo.id}`}
                  type={campo.tipo === "numero" ? "number" : "text"}
                  min={campo.tipo === "numero" ? 0 : undefined}
                  value={valores[campo.id]}
                  disabled={campo.bloqueado}
                  placeholder={campo.dica}
                  onChange={(e) =>
                    setValores((atual) => ({ ...atual, [campo.id]: e.target.value }))
                  }
                />
              )}
              {campo.ajuda ? (
                <span className="text-[12px] text-muted-foreground">{campo.ajuda}</span>
              ) : null}
            </div>
          ))}

          {children}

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
            {botao}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
