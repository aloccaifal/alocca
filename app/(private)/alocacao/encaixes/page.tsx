import type { alocacao } from "@aloca/contracts"
import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { filtrosDaBusca } from "@/components/allocation/filtros"
import type { AcoesDeEncaixe } from "@/components/fits/acoes"
import { descricaoEncaixes, explicacaoEncaixe } from "@/components/fits/fits-data"
import { FitsPanel, type OpcoesDosEncaixes } from "@/components/fits/fits-panel"
import { InfoNote } from "@/components/shared/info-note"
import { Notice } from "@/components/shared/notice"
import { TooltipProvider } from "@/components/ui/tooltip"
import { lerAulasParaEncaixe, lerSalasParaEncaixe } from "@/lib/encaixes/dados"
import { encaixarAulaAction, soltarAulaAction } from "@/lib/encaixes/actions"
import { paraResultado } from "@/lib/server/resultado"
import { lerCadastroDeSalas, lerItensDeVistoria } from "@/lib/salas/dados"
import { lerTurnos } from "@/lib/turmas/dados"

export const metadata: Metadata = {
  title: "Encaixes",
}

type Busca = Record<string, string | string[] | undefined>

const acoes: AcoesDeEncaixe = { encaixar: encaixarAulaAction, soltar: soltarAulaAction }

export default function FitsPage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider delayDuration={200}>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex flex-col">
            <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
              Encaixes de aulas sem sala
              <InfoNote assunto="encaixe" texto={explicacaoEncaixe} />
            </h1>
            <p className="max-w-[600px] pt-1 text-sm text-muted-foreground">{descricaoEncaixes}</p>
          </div>
        </div>

        {/* O banco e o searchParams só chegam na requisição. */}
        <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando as aulas…</p>}>
          <Encaixes searchParams={searchParams} />
        </Suspense>
      </TooltipProvider>
    </div>
  )
}

function inteiroPositivo(valor: string | string[] | undefined): number | null {
  const texto = Array.isArray(valor) ? valor[0] : valor
  if (!texto || !/^\d+$/.test(texto)) return null
  const n = Number(texto)
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

/** Os blocos que têm sala, os itens do formulário de vistoria e os turnos, para os filtros. */
async function lerOpcoes(): Promise<OpcoesDosEncaixes> {
  const [{ blocos }, itens, turnos] = await Promise.all([lerCadastroDeSalas(), lerItensDeVistoria(), lerTurnos()])
  return { blocos: blocos.filter((b) => b.salas > 0).map(({ id, sigla, nome }) => ({ id, sigla, nome })), itens, turnos }
}

async function Encaixes({ searchParams }: { searchParams: Promise<Busca> }) {
  const busca = await searchParams
  const filtros = filtrosDaBusca(busca)
  const aulaPedida = inteiroPositivo(busca.aula)

  let aulas: alocacao.AulaSemSala[]
  let opcoes: OpcoesDosEncaixes
  try {
    ;[aulas, opcoes] = await Promise.all([lerAulasParaEncaixe(), lerOpcoes()])
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    return (
      <Notice tom="critico" titulo="Não deu para ler as aulas sem sala.">
        {paraResultado(erro).motivo}
      </Notice>
    )
  }

  // A aula do link (?aula=) se existir; senão, a primeira que ainda está sem sala.
  const atual = aulas.find((a) => a.aula.id === aulaPedida) ?? aulas.find((a) => !a.encaixadaNa) ?? aulas[0] ?? null

  let salas: alocacao.SalasParaEncaixe | null = null
  let erroDasSalas: string | undefined
  if (atual && !atual.encaixadaNa) {
    try {
      salas = await lerSalasParaEncaixe(atual.aula.id, {
        ...(filtros.blocoId === undefined ? {} : { blocoId: filtros.blocoId }),
        itens: filtros.itens,
      })
    } catch (erro) {
      unstable_rethrow(erro)
      erroDasSalas = paraResultado(erro).motivo
    }
  }

  return (
    <FitsPanel
      aulas={aulas}
      atualId={atual?.aula.id ?? null}
      salas={salas}
      erroDasSalas={erroDasSalas}
      filtros={filtros}
      opcoes={opcoes}
      acoes={acoes}
    />
  )
}
