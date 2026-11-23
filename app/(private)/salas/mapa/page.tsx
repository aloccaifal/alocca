import type { mapa } from "@aloca/contracts"
import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { MarcarVersaoButton } from "@/components/allocation/mark-version-button"
import { explicacoesSalas } from "@/components/calendar/calendar-data"
import { RoomMapPanel, type OpcoesDoMapa } from "@/components/room-map/room-map-panel"
import { filtrosDaBusca, resumoDoMapa } from "@/components/room-map/map-view"
import { InfoNote } from "@/components/shared/info-note"
import { Notice } from "@/components/shared/notice"
import { divulgarMapaAction, mapaParaExportarAction } from "@/lib/mapa/actions"
import { lerMapa, lerVersoesDoMapa } from "@/lib/mapa/dados"
import { lerTotalDePendencias } from "@/lib/pendencias/dados"
import { paraResultado } from "@/lib/server/resultado"
import { lerCadastroDeSalas } from "@/lib/salas/dados"
import { lerCursos, lerTurnos } from "@/lib/turmas/dados"

export const metadata: Metadata = {
  title: "Mapa de salas",
}

type Busca = Record<string, string | string[] | undefined>

export default function RoomMapPage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Mapa de salas
            <InfoNote assunto="mapa" texto={explicacoesSalas.mapa} />
          </h1>
          <p className="max-w-[620px] pt-1 text-sm text-muted-foreground">
            Sala de referência de cada turma, por bloco e turno. É o documento que o
            campus consulta.
          </p>
        </div>
      </div>

      {/* O banco e o searchParams só chegam na requisição. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando o mapa…</p>}>
        <Mapa searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

/** Os blocos que têm sala, os cursos ativos e os turnos, para os filtros. */
async function lerOpcoes(): Promise<OpcoesDoMapa> {
  const [{ blocos }, cursos, turnos] = await Promise.all([lerCadastroDeSalas(), lerCursos(), lerTurnos()])
  return { blocos: blocos.filter((b) => b.salas > 0).map(({ id, sigla, nome }) => ({ id, sigla, nome })), cursos, turnos }
}

async function Mapa({ searchParams }: { searchParams: Promise<Busca> }) {
  const filtros = filtrosDaBusca(await searchParams)

  let m: mapa.MapaDoSemestre
  let versoes: mapa.VersaoDoMapa[]
  let opcoes: OpcoesDoMapa
  try {
    ;[m, versoes, opcoes] = await Promise.all([lerMapa(filtros), lerVersoesDoMapa(), lerOpcoes()])
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    return (
      <Notice tom="critico" titulo="Não deu para ler o mapa de salas.">
        {paraResultado(erro).motivo}
      </Notice>
    )
  }

  const resumo = resumoDoMapa(m)
  return (
    <RoomMapPanel
      mapa={m}
      versoes={versoes}
      filtros={filtros}
      opcoes={opcoes}
      resumo={resumo}
      obterMapa={mapaParaExportarAction}
      marcarVersao={
        // A contagem das pendências vem do banco, por requisição: o botão chega antes dela.
        <Suspense fallback={<MarcarVersaoButton resumo={resumo} divulgar={divulgarMapaAction} />}>
          <MarcarVersao resumo={resumo} />
        </Suspense>
      }
    />
  )
}

async function MarcarVersao({ resumo }: { resumo: ReturnType<typeof resumoDoMapa> }) {
  return <MarcarVersaoButton totalDePendencias={await lerTotalDePendencias()} resumo={resumo} divulgar={divulgarMapaAction} />
}
