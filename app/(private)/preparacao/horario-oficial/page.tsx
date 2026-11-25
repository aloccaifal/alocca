import { NaoEncontrado, SemPermissao } from "@aloca/services"
import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import { SchedulePanel } from "@/components/schedule/schedule-panel"
import { explicacoesHorario } from "@/components/schedule/schedule-data"
import { lerSemestreDaTela } from "@/lib/server/contexto"
import { paraResultado } from "@/lib/server/resultado"
import { importarHorarioAction, lerPlanilhaDoHorarioAction, previaDaNovaVersaoAction } from "@/lib/official-schedule/actions"
import { lerContextoDaConversao, lerVersoesDoHorario } from "@/lib/official-schedule/contexto"

export const metadata: Metadata = {
  title: "Horário oficial",
}

const acoes = { previa: previaDaNovaVersaoAction, importar: importarHorarioAction, lerPlanilha: lerPlanilhaDoHorarioAction }

export default function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string }>
}) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Horário oficial
            <InfoNote assunto="horário oficial" texto={explicacoesHorario.tela} />
          </h1>
          <p className="max-w-[640px] pt-1 text-sm text-muted-foreground">
            Importe o PDF do horário oficial publicado pelo D.E. O sistema lê turmas,
            disciplinas, docentes, faixas de horário e laboratórios. Sem o PDF, use a
            planilha modelo.
          </p>
        </div>
      </div>

      {/*
       * O searchParams só chega na requisição. Até lá, o painel na aba padrão
       * segura o lugar, igual à tela aberta sem ?aba, para não piscar.
       */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando o horário oficial…</p>}>
        <Horario searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

/** Uma leitura da página; sem permissão (ou sem semestre), só aquela parte fica de fora, com o motivo. */
async function seDer<T>(ler: () => Promise<T>): Promise<{ dados: T | null; erro?: string }> {
  try {
    return { dados: await ler() }
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    if (erro instanceof NaoEncontrado || erro instanceof SemPermissao) return { dados: null, erro: erro.message }
    return { dados: null, erro: paraResultado(erro).motivo }
  }
}

async function Horario({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const [{ aba }, semestre, contexto, versoes] = await Promise.all([
    searchParams,
    seDer(async () => {
      const { codigo, inicio, fim } = await lerSemestreDaTela()
      return { codigo, inicio, fim }
    }),
    seDer(lerContextoDaConversao),
    seDer(lerVersoesDoHorario),
  ])
  return (
    <SchedulePanel
      initialTab={aba ?? "importacao"}
      semestre={semestre.dados}
      contexto={contexto.dados}
      versoes={versoes.dados?.versoes ?? null}
      erro={versoes.erro}
      acoes={acoes}
    />
  )
}
