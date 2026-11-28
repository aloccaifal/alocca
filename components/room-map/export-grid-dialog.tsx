"use client"

import { useEffect, useRef, useState } from "react"
import { Download } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Notice } from "@/components/shared/notice"

import { baixarDocumento } from "../shared/download"
import { nomeDoArquivoDaGrade, urlDasPlacas } from "./sign-logic"

type SalaDoBloco = { id: number; codigo: string; bloco: { id: number; sigla: string; nome: string } }

/**
 * Exporta a semana típica da sala, ou de todas as salas ativas do bloco dela, uma página por sala e
 * com a data da exportação no rodapé (RF069). A página é a mesma da placa, e o PDF sai do servidor (A6).
 */
export function ExportarGradeSemanal({
  salaId,
  salas,
  semestre,
}: {
  salaId: number
  /** As salas ativas, com o bloco de cada uma. */
  salas: SalaDoBloco[]
  semestre: string
}) {
  const [aberto, setAberto] = useState(false)
  const [escopo, setEscopo] = useState<"sala" | "bloco">("sala")
  const [buscando, setBuscando] = useState(false)
  const [recusa, setRecusa] = useState<string | null>(null)
  // Fechar o diálogo invalida a exportação que está no ar: ela não fecha o diálogo seguinte.
  const exportacao = useRef(0)
  // Sair da tela com o arquivo vindo também cancela: ele não baixa depois.
  useEffect(
    () => () => {
      exportacao.current += 1
    },
    [],
  )

  const sala = salas.find((s) => s.id === salaId)
  if (!sala) return null
  const doBloco = salas.filter((s) => s.bloco.id === sala.bloco.id)
  const arquivo = nomeDoArquivoDaGrade(semestre, escopo === "sala" ? sala.codigo : sala.bloco.sigla)

  function fechar() {
    exportacao.current += 1
    setAberto(false)
    setBuscando(false)
    setRecusa(null)
  }

  async function exportar() {
    const minha = ++exportacao.current
    setBuscando(true)
    setRecusa(null)
    // Cancelado enquanto o arquivo vinha, ele não baixa.
    const motivo = await baixarDocumento(
      urlDasPlacas(escopo === "sala" ? { salaId: sala!.id } : { blocoId: sala!.bloco.id }),
      arquivo,
      () => minha === exportacao.current,
    )
    if (minha !== exportacao.current) return
    setBuscando(false)
    if (motivo) setRecusa(motivo)
    else setAberto(false)
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setAberto(true)}>
        <Download />
        Exportar grade semanal
      </Button>

      {aberto ? (
        <Dialog open onOpenChange={(v) => !v && fechar()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Exportar grade semanal</DialogTitle>
              <DialogDescription>Uma página por sala, com a data da exportação.</DialogDescription>
            </DialogHeader>

            <div className="grid gap-4">
              <fieldset className="grid gap-2">
                <legend className="text-[12.5px] text-muted-foreground">Salas</legend>
                <RadioGroup value={escopo} onValueChange={(v) => setEscopo(v as "sala" | "bloco")} className="grid gap-2">
                  <label className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm has-[[aria-checked=true]]:border-primary has-[[aria-checked=true]]:bg-secondary/60">
                    <RadioGroupItem value="sala" aria-label={`Só a ${sala.codigo}`} />
                    <span>Só a {sala.codigo}</span>
                  </label>
                  <label className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm has-[[aria-checked=true]]:border-primary has-[[aria-checked=true]]:bg-secondary/60">
                    <RadioGroupItem
                      value="bloco"
                      aria-label={`Todas as salas do ${sala.bloco.nome} (${doBloco.length === 1 ? "1 sala" : `${doBloco.length} salas`})`}
                    />
                    <span>
                      Todas as salas do {sala.bloco.nome} ({doBloco.length === 1 ? "1 sala" : `${doBloco.length} salas`})
                    </span>
                  </label>
                </RadioGroup>
              </fieldset>

              <Notice tom="info">
                Arquivo: <b className="font-mono">{arquivo}</b>. A grade mostra a semana típica, com aulas, laboratórios e usos
                fixos, e o rodapé traz a data da exportação.
              </Notice>

              {recusa ? (
                <p role="alert" className="text-[13px] text-destructive">
                  {recusa}
                </p>
              ) : null}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={fechar}>
                Cancelar
              </Button>
              <Button type="button" disabled={buscando} onClick={exportar}>
                <Download />
                {buscando ? "Gerando…" : "Exportar PDF"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  )
}
