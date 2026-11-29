"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ArrowLeft, Download, Search } from "lucide-react"
import type { disponibilidade } from "@aloca/contracts"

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
import { Notice } from "@/components/shared/notice"
import { SectionCard } from "@/components/shared/section-card"
import { SectionTitle } from "@/components/shared/section-title"

import { baixarDocumento } from "../shared/download"
import { PlacaDaSala } from "./sign"
import { nomeDoArquivoDaPlaca, nomeDoArquivoDasPlacas, urlDasPlacas } from "./sign-logic"

type Bloco = { id: number; sigla: string; nome: string }
type SalaDaLista = { id: number; codigo: string; tipo: "convencional" | "laboratorio"; capacidade: number | null; bloco: Bloco }

/**
 * As placas das salas para imprimir: a prévia é a semana típica da sala escolhida, como o serviço a devolve.
 * O bloco e a sala moram na URL. O PDF sai do servidor (A6), pelo Gotenberg, uma placa por página.
 */
export function PlacasTela({
  blocos,
  salas,
  blocoId,
  grade,
  erro,
  semestre,
  versao,
  data,
}: {
  blocos: Bloco[]
  /** As salas ativas. */
  salas: SalaDaLista[]
  blocoId: number | undefined
  /** A semana típica da sala escolhida; nula sem sala ou quando a leitura foi recusada. */
  grade: disponibilidade.GradeDaSala | null
  erro?: string
  semestre: string
  /** O número da última versão divulgada do mapa; `null` sem versão. */
  versao: number | null
  /** Hoje, como sai na placa. */
  data: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [busca, setBusca] = useState("")
  const [exportando, setExportando] = useState(false)
  const [escopo, setEscopo] = useState<"bloco" | "todas">("bloco")
  const [semAula, setSemAula] = useState(false)
  const [buscando, setBuscando] = useState(false)
  const [recusa, setRecusa] = useState<string | null>(null)
  // A recusa ao baixar só a placa da sala escolhida, fora do diálogo.
  const [recusaDaPlaca, setRecusaDaPlaca] = useState<string | null>(null)
  const [baixandoPlaca, setBaixandoPlaca] = useState(false)
  // Cada exportação tem um número; fechar o diálogo invalida a que está no ar, e ela não fecha o seguinte.
  const exportacao = useRef(0)
  // A placa avulsa tem o próprio número: fechar o diálogo de várias não a cancela.
  const placaPedida = useRef(0)
  // Sair da tela com o arquivo vindo também cancela: ele não baixa depois.
  useEffect(
    () => () => {
      exportacao.current += 1
      placaPedida.current += 1
    },
    [],
  )

  const bloco = blocos.find((b) => b.id === blocoId) ?? blocos[0]
  const doBloco = useMemo(() => salas.filter((s) => s.bloco.id === bloco?.id), [salas, bloco])
  const filtradas = doBloco.filter((s) => s.codigo.toLowerCase().includes(busca.trim().toLowerCase()))
  const noEscopo = escopo === "todas" ? salas : doBloco
  const arquivoDasPlacas = nomeDoArquivoDasPlacas(semestre, escopo === "bloco" ? bloco?.sigla : undefined)

  function ir(proximos: { bloco?: number; sala?: number }) {
    const url = new URLSearchParams()
    if (proximos.bloco !== undefined) url.set("bloco", String(proximos.bloco))
    if (proximos.sala !== undefined) url.set("sala", String(proximos.sala))
    router.replace(url.size ? `${pathname}?${url}` : pathname, { scroll: false })
  }

  function fecharDialogo() {
    exportacao.current += 1
    setBuscando(false)
    setExportando(false)
    setRecusa(null)
  }

  async function exportar() {
    const minha = ++exportacao.current
    setBuscando(true)
    setRecusa(null)
    const url = urlDasPlacas({ ...(escopo === "bloco" && bloco ? { blocoId: bloco.id } : {}), soComUso: !semAula })
    // Cancelado enquanto o arquivo vinha, ele não baixa.
    const motivo = await baixarDocumento(url, arquivoDasPlacas, () => minha === exportacao.current)
    if (minha !== exportacao.current) return
    setBuscando(false)
    if (!motivo) return setExportando(false)
    // Sem sala com uso no escopo, a saída é incluir as salas sem aula.
    setRecusa(!semAula && motivo.startsWith("Nenhuma sala") ? `${motivo} Marque “Incluir salas sem aulas” para gerar as placas mesmo assim.` : motivo)
  }

  async function exportarEstaPlaca() {
    if (!grade) return
    const minha = ++placaPedida.current
    setBaixandoPlaca(true)
    const motivo = await baixarDocumento(
      urlDasPlacas({ salaId: grade.sala.id }),
      nomeDoArquivoDaPlaca(grade.sala.codigo, semestre),
      () => minha === placaPedida.current,
    )
    if (minha !== placaPedida.current) return
    setRecusaDaPlaca(motivo)
    setBaixandoPlaca(false)
  }

  const nomeDoBloco = (id: number) => blocos.find((b) => b.id === id)?.nome ?? ""

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.24px]">Placas das salas</h1>
          <p className="max-w-[620px] pt-1 text-sm text-muted-foreground">
            Horário de cada sala para imprimir e afixar na porta: disciplina e turma em cada faixa de horário. Sai em
            PDF, uma sala por página, em preto e branco.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/salas/mapa">
              <ArrowLeft />
              Voltar ao mapa
            </Link>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setExportando(true)} disabled={salas.length === 0}>
            <Download />
            Exportar todas as placas
          </Button>
          <Button size="sm" onClick={() => void exportarEstaPlaca()} disabled={!grade || baixandoPlaca}>
            <Download />
            {baixandoPlaca ? "Gerando…" : "Exportar esta placa"}
          </Button>
        </div>
      </div>

      {recusaDaPlaca ? (
        <Notice tom="critico" titulo="Não deu para gerar a placa.">
          {recusaDaPlaca}
        </Notice>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(240px,300px)_minmax(0,1fr)]">
        <SectionCard>
          <div className="flex flex-col gap-3 border-b px-4 pb-3.5 pt-4">
            <label className="flex flex-col gap-1.5 text-xs font-medium">
              Bloco
              <select
                className="h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={bloco?.id ?? ""}
                onChange={(e) => ir({ bloco: Number(e.target.value) })}
              >
                {blocos.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nome}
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
                {filtradas.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => ir({ bloco: s.bloco.id, sala: s.id })}
                      aria-pressed={grade?.sala.id === s.id}
                      className={`grid w-full gap-0.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-muted ${
                        grade?.sala.id === s.id ? "bg-accent text-accent-foreground" : ""
                      }`}
                    >
                      <b className="font-mono">{s.codigo}</b>
                      <span className="text-[12.5px] text-muted-foreground">
                        {s.tipo === "laboratorio" ? "laboratório" : "sala de aula"} · {s.capacidade ?? "?"} cadeiras
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </SectionCard>

        <SectionCard>
          <SectionTitle
            titulo="Prévia da placa"
            descricao="Como sai no PDF: uma página por sala, em paisagem, em preto e branco."
            acao={grade ? <span className="font-mono text-[13px] text-muted-foreground">{nomeDoArquivoDaPlaca(grade.sala.codigo, semestre)}</span> : null}
          />
          <div className="placa-previa overflow-auto bg-muted p-4">
            {erro ? (
              <Notice tom="critico" titulo="Não deu para ler a placa.">
                {erro}
              </Notice>
            ) : grade ? (
              <PlacaDaSala grade={grade} blocoNome={nomeDoBloco(grade.sala.bloco.id)} semestre={semestre} versao={versao} data={data} />
            ) : (
              <div className="rounded-md border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">Escolha uma sala</div>
            )}
          </div>
        </SectionCard>
      </div>

      {exportando ? (
        <Dialog open onOpenChange={(aberto) => !aberto && fecharDialogo()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Exportar todas as placas</DialogTitle>
              <DialogDescription>Um único PDF, com uma placa por página.</DialogDescription>
            </DialogHeader>

            <div className="grid gap-4">
              <fieldset className="grid gap-2">
                <legend className="text-[12.5px] text-muted-foreground">Escopo</legend>
                <RadioGroup value={escopo} onValueChange={(v) => setEscopo(v as "bloco" | "todas")} className="grid gap-2">
                  <label className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm has-[[aria-checked=true]]:border-primary has-[[aria-checked=true]]:bg-secondary/60">
                    <RadioGroupItem value="bloco" aria-label={`${bloco?.nome}, ${doBloco.length} salas`} />
                    <span>
                      {bloco?.nome} ({doBloco.length} salas)
                    </span>
                  </label>
                  <label className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm has-[[aria-checked=true]]:border-primary has-[[aria-checked=true]]:bg-secondary/60">
                    <RadioGroupItem value="todas" aria-label={`Todas as salas ativas do campus, ${salas.length} salas`} />
                    <span>Todas as salas ativas do campus ({salas.length} salas)</span>
                  </label>
                </RadioGroup>
              </fieldset>

              <label className="flex items-center gap-2.5 text-sm">
                <Checkbox checked={semAula} onCheckedChange={(v) => setSemAula(v === true)} aria-label="Incluir salas sem aulas no semestre" />
                Incluir salas sem aulas no semestre
              </label>

              <Notice tom="info">
                Arquivo: <b className="font-mono">{arquivoDasPlacas}</b>
              </Notice>

              {recusa ? (
                <p role="alert" className="text-[13px] text-destructive">
                  {recusa}
                </p>
              ) : null}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={fecharDialogo}>
                Cancelar
              </Button>
              <Button type="button" disabled={buscando || noEscopo.length === 0} onClick={exportar}>
                <Download />
                {buscando ? "Gerando…" : "Exportar PDF"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

    </div>
  )
}
