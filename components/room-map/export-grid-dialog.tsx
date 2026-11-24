"use client"

import { useEffect, useRef, useState } from "react"
import { Download, Printer } from "lucide-react"
import type { disponibilidade } from "@aloca/contracts"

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
import type { Resultado } from "@/lib/server/resultado"

import { PlacaDaSala } from "./sign"
import { nomeDoArquivoDaGrade } from "./sign-logic"

type SalaDoBloco = { id: number; codigo: string; bloco: { id: number; sigla: string; nome: string } }

const FALHA = "Não foi possível ler as grades agora. Tente de novo."

/**
 * Exporta a semana típica da sala, ou de todas as salas ativas do bloco dela, uma página por sala e
 * com a data da exportação no rodapé (RF069). A página é a mesma da placa: o PDF sai do navegador.
 */
export function ExportarGradeSemanal({
  salaId,
  salas,
  semestre,
  versao,
  data,
  gradesDasPlacas,
}: {
  salaId: number
  /** As salas ativas, com o bloco de cada uma. */
  salas: SalaDoBloco[]
  semestre: string
  versao: number | null
  /** Hoje, como sai no rodapé. */
  data: string
  gradesDasPlacas: (salaIds: number[]) => Promise<Resultado<disponibilidade.GradeDaSala[]>>
}) {
  const [aberto, setAberto] = useState(false)
  const [escopo, setEscopo] = useState<"sala" | "bloco">("sala")
  const [buscando, setBuscando] = useState(false)
  const [recusa, setRecusa] = useState<string | null>(null)
  const [impressao, setImpressao] = useState<disponibilidade.GradeDaSala[] | null>(null)
  // Fechar o diálogo invalida a exportação que está no ar: ela não imprime.
  const exportacao = useRef(0)

  useEffect(() => {
    if (!impressao) return
    const aoTerminar = () => setImpressao(null)
    window.addEventListener("afterprint", aoTerminar)
    window.print()
    return () => window.removeEventListener("afterprint", aoTerminar)
  }, [impressao])

  const sala = salas.find((s) => s.id === salaId)
  if (!sala) return null
  const doBloco = salas.filter((s) => s.bloco.id === sala.bloco.id)
  const alvo = escopo === "sala" ? [sala] : doBloco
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
    try {
      const resultado = await gradesDasPlacas(alvo.map((s) => s.id))
      if (minha !== exportacao.current) return
      if (!resultado.ok) return setRecusa(resultado.motivo)
      setAberto(false)
      setImpressao(resultado.dados)
    } catch (falha) {
      console.error(falha)
      if (minha === exportacao.current) setRecusa(FALHA)
    } finally {
      if (minha === exportacao.current) setBuscando(false)
    }
  }

  const nomeDoBloco = (id: number) => salas.find((s) => s.bloco.id === id)?.bloco.nome ?? ""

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

              <Notice tom="atencao" titulo="O PDF sai do navegador">
                Escolha “Salvar como PDF” na janela de impressão, em paisagem.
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
                <Printer />
                Exportar PDF
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {impressao ? (
        <div data-print-placa className="hidden print:block">
          {impressao.map((g) => (
            <PlacaDaSala
              key={g.sala.id}
              grade={g}
              blocoNome={nomeDoBloco(g.sala.bloco.id)}
              semestre={g.semestre.codigo}
              versao={versao}
              data={data}
            />
          ))}
        </div>
      ) : null}
    </>
  )
}
