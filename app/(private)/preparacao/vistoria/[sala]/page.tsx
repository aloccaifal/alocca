import type { Metadata } from "next"
import Link from "next/link"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { RoomInspection } from "@/components/inspection/inspection-form"
import { Notice } from "@/components/shared/notice"
import { Button } from "@/components/ui/button"
import { paraResultado } from "@/lib/server/resultado"
import { concluirVistoriaAction, descartarRascunhoAction, salvarRascunhoAction } from "@/lib/vistoria/actions"
import { lerFormularioDaSala } from "@/lib/vistoria/dados"

export const metadata: Metadata = {
  title: "Vistoria da sala",
}

type Props = { params: Promise<{ sala: string }> }

const acoes = { salvar: salvarRascunhoAction, concluir: concluirVistoriaAction, descartar: descartarRascunhoAction }

export default function RoomInspectionPage({ params }: Props) {
  return (
    <div className="flex flex-1 flex-col px-7 py-6">
      {/* O código da URL e o banco só chegam na requisição. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando a vistoria…</p>}>
        <Vistoria params={params} />
      </Suspense>
    </div>
  )
}

async function Vistoria({ params }: Props) {
  const codigo = decodeURIComponent((await params).sala)
  let dados: Awaited<ReturnType<typeof lerFormularioDaSala>> = null
  let erro: string | undefined
  try {
    dados = await lerFormularioDaSala(codigo)
  } catch (falha) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(falha)
    erro = paraResultado(falha).motivo
  }
  if (dados) return <RoomInspection sala={dados.sala} semestre={dados.semestre} formulario={dados.formulario} acoes={acoes} somenteLeitura={!dados.podeAlterar} />
  return (
    <div className="flex flex-col gap-4">
      <Notice tom={erro ? "critico" : "atencao"} titulo={erro ? "Não deu para abrir a vistoria." : "Sala que não está cadastrada."}>
        {erro ?? `Não há a sala ${codigo} no cadastro. Volte à lista e escolha uma sala.`}
      </Notice>
      <Button type="button" variant="outline" size="sm" className="self-start" asChild>
        <Link href="/preparacao/vistoria">Voltar à vistoria</Link>
      </Button>
    </div>
  )
}
