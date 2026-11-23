"use client";

import { useEffect, useRef, useState } from "react";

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

  opcional?: boolean

  bloqueado?: boolean
  dica?: string
  ajuda?: string
}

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
  /** Devolve o motivo da recusa, ou `null` se gravou. Pode ser assíncrona. */
  onSalvar: (valores: Record<string, string>) => string | null | Promise<string | null>
  onFechar: () => void
  children?: React.ReactNode
}) {
  const [valores, setValores] = useState<Record<string, string>>(() =>
    Object.fromEntries(campos.map((c) => [c.id, c.valor ?? ""])),
  )
  const [erro, setErro] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)
  // Se o editor saiu (o pai trocou de modo) enquanto gravava, a resposta não fecha o que abriu depois.
  const montado = useRef(true)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  async function salvar() {
    const falta = campos.find((c) => !c.opcional && !c.bloqueado && !valores[c.id]?.trim())
    if (falta) {
      setErro(`Preencha ${falta.rotulo.toLowerCase()}.`)
      return
    }
    const retorno = onSalvar(valores)
    let motivo: string | null
    if (retorno instanceof Promise) {
      setGravando(true)
      try {
        motivo = await retorno
      } catch {
        motivo = "Não foi possível gravar agora. Tente de novo."
      } finally {
        if (montado.current) setGravando(false)
      }
    } else {
      motivo = retorno
    }
    if (!montado.current) return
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
          <Button type="button" onClick={salvar} disabled={gravando}>
            {botao}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
