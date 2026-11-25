import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import { InspectionPanel } from "@/components/inspection/inspection-panel"
import { PrintFormButton } from "@/components/inspection/print-form-dialog"
import { explicacoesVistoria } from "@/components/inspection/inspection-data"
import { Notice } from "@/components/shared/notice"
import { paraResultado } from "@/lib/server/resultado"
import { lerVistoriasDoSemestre } from "@/lib/vistoria/dados"

export const metadata: Metadata = {
  title: "Vistoria",
}

export default function InspectionPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      {/* O semestre e as vistorias vêm do banco, na requisição. */}
      <Suspense fallback={<Cabecalho semestre={null} />}>
        <Vistorias />
      </Suspense>
    </div>
  )
}

async function Vistorias() {
  let dados: Awaited<ReturnType<typeof lerVistoriasDoSemestre>> | null = null
  let erro: string | undefined
  try {
    dados = await lerVistoriasDoSemestre()
  } catch (falha) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(falha)
    erro = paraResultado(falha).motivo
  }
  if (!dados) {
    return (
      <>
        <Cabecalho semestre={null} />
        <Notice tom="critico" titulo="Não deu para abrir a vistoria.">
          {erro}
        </Notice>
      </>
    )
  }
  return (
    <>
      <Cabecalho
        semestre={dados.semestre}
        impressao={
          <PrintFormButton
            semestre={dados.semestre}
            salas={dados.ativas}
            blocos={dados.blocos}
            itens={dados.itens.filter((i) => i.noFormulario).map((i) => i.nome)}
          />
        }
      />
      <InspectionPanel salas={dados.salas} blocos={dados.blocos} />
    </>
  )
}

function Cabecalho({ semestre, impressao }: { semestre: string | null; impressao?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-5">
      <div className="flex flex-col">
        <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
          {semestre ? `Vistoria de ${semestre}` : "Vistoria"}
          <InfoNote assunto="vistoria" texto={explicacoesVistoria.lista} />
        </h1>
        <p className="max-w-[640px] pt-1 text-sm text-muted-foreground">
          Conferência de cadeiras e itens de vistoria de cada sala. A capacidade vem da vistoria mais recente.
        </p>
      </div>
      {impressao}
    </div>
  )
}
