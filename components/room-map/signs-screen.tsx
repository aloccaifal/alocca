"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Download, Printer, Search } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { blocos, type Sala } from "@/components/allocation/rooms-data"
import type { Turma } from "@/components/classes/classes-data"
import { Notice } from "@/components/shared/notice"
import { SectionCard } from "@/components/shared/section-card"
import { SectionTitle } from "@/components/shared/section-title"

import { PlacaDaSala } from "./sign"
import {
  nomeDoArquivoDasPlacas,
  nomeDoArquivoDaPlaca,
  turnosComAula,
} from "./sign-logic"

export function PlacasTela({
  salas,
  turmas,
  encaixes,
  semestre,
  versao,
  data,
}: {
  salas: Sala[]
  turmas: Turma[]
  encaixes: Record<string, string>
  semestre: string
  /** O número da última versão divulgada do mapa; `null` sem versão. */
  versao: number | null
  data: string
}) {
  const blocosDaLista = useMemo(() => [...new Set(salas.map((s) => s.bloco))], [salas])
  const [bloco, setBloco] = useState(blocosDaLista[0] ?? "")
  const [busca, setBusca] = useState("")
  const [escolhida, setEscolhida] = useState<string | null>(null)
  const [exportando, setExportando] = useState(false)
  const [escopo, setEscopo] = useState<"bloco" | "todas">("bloco")
  const [semAula, setSemAula] = useState(false)
  const [impressao, setImpressao] = useState<Sala[] | null>(null)

  const ativas = salas.filter((s) => s.situacao === "Ativa")
  const filtradas = ativas.filter(
    (s) =>
      (!bloco || s.bloco === bloco) &&
      s.codigo.toLowerCase().includes(busca.trim().toLowerCase()),
  )
  const atual = filtradas.find((s) => s.codigo === escolhida) ?? filtradas[0] ?? null

  const turnosPorSala = new Map(
    ativas.map((s) => [s.codigo, turnosComAula({ sala: s, turmas, encaixes })]),
  )

  const noEscopo = escopo === "todas" ? ativas : filtradas
  const listaParaExportar = noEscopo.filter(
    (s) => semAula || (turnosPorSala.get(s.codigo)?.length ?? 0) > 0,
  )
  const arquivoDasPlacas = nomeDoArquivoDasPlacas(semestre, escopo === "bloco" ? bloco : undefined)

  useEffect(() => {
    if (!impressao) return
    const aoTerminar = () => setImpressao(null)
    window.addEventListener("afterprint", aoTerminar)
    window.print()
    return () => window.removeEventListener("afterprint", aoTerminar)
  }, [impressao])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.24px]">
            Placas das salas
          </h1>
          <p className="max-w-[620px] pt-1 text-sm text-muted-foreground">
            Horário de cada sala para imprimir e afixar na porta: disciplina, docente e turma em
            cada faixa de horário. Sai em PDF, uma sala por página, em preto e branco.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/salas/mapa">
              <ArrowLeft />
              Voltar ao mapa
            </Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setExportando(true)}
            disabled={listaParaExportar.length === 0}
          >
            <Download />
            Exportar todas as placas
          </Button>
          <Button size="sm" onClick={() => atual && setImpressao([atual])} disabled={!atual}>
            <Download />
            Exportar esta placa
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(240px,300px)_minmax(0,1fr)]">
        <SectionCard>
          <div className="flex flex-col gap-3 border-b px-4 pb-3.5 pt-4">
            <label className="flex flex-col gap-1.5 text-xs font-medium">
              Bloco
              <select
                className="h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={bloco}
                onChange={(e) => setBloco(e.target.value)}
              >
                {blocosDaLista.map((b) => (
                  <option key={b} value={b}>
                    {blocos[b] ?? b}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 rounded-md border border-border px-2">
              <Search className="size-4 text-muted-foreground" aria-hidden />
              <span className="sr-only">Buscar sala</span>
              <input
                className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                placeholder="Buscar sala"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </label>
            <p className="text-xs text-muted-foreground">{filtradas.length} salas</p>
          </div>
          <div className="p-2">
            {filtradas.length === 0 ? (
              <div className="rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                <p>Nenhuma sala</p>
                <p className="text-xs">Mude o bloco ou a busca.</p>
              </div>
            ) : (
              <ul className="grid max-h-[420px] gap-0.5 overflow-y-auto">
                {filtradas.map((s) => {
                  const turnos = turnosPorSala.get(s.codigo) ?? []
                  return (
                    <li key={s.codigo}>
                      <button
                        type="button"
                        onClick={() => setEscolhida(s.codigo)}
                        aria-pressed={atual?.codigo === s.codigo}
                        className={`grid w-full gap-0.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-muted ${
                          atual?.codigo === s.codigo ? "bg-accent text-accent-foreground" : ""
                        }`}
                      >
                        <b className="font-mono">{s.codigo}</b>
                        <span className="text-[12.5px] text-muted-foreground">
                          {turnos.length
                            ? `aulas: ${turnos.map((t) => t.toLowerCase()).join(", ")}`
                            : "sem aulas no semestre"}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </SectionCard>

        <SectionCard>
          <SectionTitle
            titulo="Prévia da placa"
            descricao="Como sai no PDF: uma página por sala, em paisagem, em preto e branco."
            acao={
              atual ? (
                <span className="font-mono text-[13px] text-muted-foreground">
                  {nomeDoArquivoDaPlaca(atual.codigo, semestre)}
                </span>
              ) : null
            }
          />
          <div className="placa-previa overflow-auto bg-muted p-4">
            {atual ? (
              <PlacaDaSala
                sala={atual}
                turmas={turmas}
                encaixes={encaixes}
                semestre={semestre}
                versao={versao}
                data={data}
              />
            ) : (
              <div className="rounded-md border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
                Escolha uma sala
              </div>
            )}
          </div>
        </SectionCard>
      </div>

      {exportando ? (
        <Dialog open onOpenChange={(aberto) => !aberto && setExportando(false)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Exportar todas as placas</DialogTitle>
              <DialogDescription>Um único PDF, com uma placa por página.</DialogDescription>
            </DialogHeader>

            <div className="grid gap-4">
              <fieldset className="grid gap-2">
                <legend className="text-[12.5px] text-muted-foreground">Escopo</legend>
                <RadioGroup
                  value={escopo}
                  onValueChange={(v) => setEscopo(v as "bloco" | "todas")}
                  className="grid gap-2"
                >
                  <label className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm has-[[aria-checked=true]]:border-primary has-[[aria-checked=true]]:bg-secondary/60">
                    <RadioGroupItem
                      value="bloco"
                      aria-label={`${blocos[bloco] ?? bloco}, ${filtradas.length} salas`}
                    />
                    <span>
                      {blocos[bloco] ?? bloco} ({filtradas.length} salas)
                    </span>
                  </label>
                  <label className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm has-[[aria-checked=true]]:border-primary has-[[aria-checked=true]]:bg-secondary/60">
                    <RadioGroupItem
                      value="todas"
                      aria-label={`Todas as salas ativas do campus, ${ativas.length} salas`}
                    />
                    <span>Todas as salas ativas do campus ({ativas.length} salas)</span>
                  </label>
                </RadioGroup>
              </fieldset>

              <label className="flex items-center gap-2.5 text-sm">
                <Checkbox
                  checked={semAula}
                  onCheckedChange={(v) => setSemAula(v === true)}
                  aria-label="Incluir salas sem aulas no semestre"
                />
                Incluir salas sem aulas no semestre
              </label>

              <Notice tom="info">
                Arquivo: <b className="font-mono">{arquivoDasPlacas}</b>
              </Notice>

              <Notice tom="atencao" titulo="O PDF sai do navegador">
                Escolha “Salvar como PDF” na janela de impressão, em paisagem e em preto e
                branco.
              </Notice>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setExportando(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setExportando(false)
                  setImpressao(listaParaExportar)
                }}
              >
                <Printer />
                Exportar PDF
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {impressao ? (
        <div data-print-placa className="hidden print:block">
          {impressao.map((s) => (
            <PlacaDaSala
              key={s.codigo}
              sala={s}
              turmas={turmas}
              encaixes={encaixes}
              semestre={semestre}
              versao={versao}
              data={data}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

