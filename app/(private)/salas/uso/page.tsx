import type { disponibilidade } from "@aloca/contracts"
import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { explicacoesSalas } from "@/components/calendar/calendar-data"
import { InfoNote } from "@/components/shared/info-note"
import { UsagePanel } from "@/components/usage/usage-panel"
import { filtrosDaBusca } from "@/components/usage/usage-filters"
import { paraResultado } from "@/lib/server/resultado"
import { lerCadastroDeSalas } from "@/lib/salas/dados"
import { lerUsoDasSalas } from "@/lib/uso/dados"

export const metadata: Metadata = {
  title: "Uso e aproveitamento",
}

type Busca = Record<string, string | string[] | undefined>

export default function UsagePage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Uso e aproveitamento das salas
            <InfoNote assunto="uso" texto={explicacoesSalas.uso} />
          </h1>
          <p className="max-w-[620px] pt-1 text-sm text-muted-foreground">
            Semana típica do semestre. Ajuda a ver sala sobrando e turma em sala
            grande demais.
          </p>
        </div>
      </div>

      {/* O banco e o searchParams só chegam na requisição. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando o uso das salas…</p>}>
        <Uso searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function Uso({ searchParams }: { searchParams: Promise<Busca> }) {
  const filtros = filtrosDaBusca(await searchParams)

  let uso: disponibilidade.UsoDasSalas
  let blocos: { id: number; sigla: string; nome: string }[]
  try {
    const [lido, cadastro] = await Promise.all([lerUsoDasSalas(filtros), lerCadastroDeSalas()])
    uso = lido
    blocos = cadastro.blocos.filter((b) => b.salas > 0).map(({ id, sigla, nome }) => ({ id, sigla, nome }))
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    return <UsagePanel uso={null} filtros={filtros} opcoes={{ blocos: [] }} erroDeLeitura={paraResultado(erro).motivo} />
  }
  return <UsagePanel uso={uso} filtros={filtros} opcoes={{ blocos }} />
}
