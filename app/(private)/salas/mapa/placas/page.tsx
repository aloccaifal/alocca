import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { dataEmDia } from "@/components/room-map/map-view"
import { PlacasTela } from "@/components/room-map/signs-screen"
import { Notice } from "@/components/shared/notice"
import { lerResumoDoMapa } from "@/lib/mapa/dados"
import { gradesDasPlacasAction } from "@/lib/placas/actions"
import { lerGradeDaSala } from "@/lib/placas/dados"
import { lerCadastroDeSalas } from "@/lib/salas/dados"
import { lerSemestreDeTrabalho } from "@/lib/server/contexto"
import { hoje } from "@/lib/server/hoje"
import { paraResultado } from "@/lib/server/resultado"

export const metadata: Metadata = {
  title: "Placas das salas",
}

type Busca = Record<string, string | string[] | undefined>

export default function PlacasPage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      {/* As placas datam o dia de hoje e levam a versão do mapa: ambos são da visita, não do build. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando as placas…</p>}>
        <Placas searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

function positivo(valor: string | string[] | undefined): number | undefined {
  const texto = Array.isArray(valor) ? valor[0] : valor
  return texto && /^\d+$/.test(texto) && Number(texto) > 0 ? Number(texto) : undefined
}

async function Placas({ searchParams }: { searchParams: Promise<Busca> }) {
  const busca = await searchParams

  let cadastro: Awaited<ReturnType<typeof lerCadastroDeSalas>>
  let resumo: Awaited<ReturnType<typeof lerResumoDoMapa>>
  let semestreDeTrabalho: string
  try {
    ;[cadastro, resumo, { codigo: semestreDeTrabalho }] = await Promise.all([lerCadastroDeSalas(), lerResumoDoMapa(), lerSemestreDeTrabalho()])
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    return (
      <Notice tom="critico" titulo="Não deu para abrir as placas.">
        {paraResultado(erro).motivo}
      </Notice>
    )
  }

  const salas = cadastro.salas
    .filter((s) => s.situacao === "ativa")
    .map(({ id, codigo, tipo, capacidade, bloco }) => ({ id, codigo, tipo, capacidade, bloco }))
  const blocos = cadastro.blocos.filter((b) => salas.some((s) => s.bloco.id === b.id)).map(({ id, sigla, nome }) => ({ id, sigla, nome }))

  // A sala da URL manda; senão a primeira do bloco; e o bloco da URL, ou o da sala, ou o primeiro.
  const salaPedida = salas.find((s) => s.id === positivo(busca.sala))
  const blocoId = blocos.find((b) => b.id === positivo(busca.bloco))?.id ?? salaPedida?.bloco.id ?? blocos[0]?.id
  const sala = (salaPedida?.bloco.id === blocoId ? salaPedida : undefined) ?? salas.find((s) => s.bloco.id === blocoId)

  let grade: Awaited<ReturnType<typeof lerGradeDaSala>> = null
  let erro: string | undefined
  if (sala) {
    try {
      grade = await lerGradeDaSala(sala.id)
    } catch (falha) {
      unstable_rethrow(falha)
      erro = paraResultado(falha).motivo
    }
  }

  return (
    <PlacasTela
      blocos={blocos}
      salas={salas}
      blocoId={blocoId}
      grade={grade}
      erro={erro}
      semestre={grade?.semestre.codigo ?? semestreDeTrabalho}
      versao={resumo?.versaoAtual ?? null}
      data={dataEmDia(hoje())}
      gradesDasPlacas={gradesDasPlacasAction}
    />
  )
}
