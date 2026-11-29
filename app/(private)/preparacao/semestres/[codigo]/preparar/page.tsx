import type { Metadata } from "next"
import Link from "next/link"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { PreparationWizard } from "@/components/semesters/preparation-wizard"
import { Notice } from "@/components/shared/notice"
import { alterarSemestreAction, herdarAction } from "@/lib/semestres/actions"
import { lerPreparacao } from "@/lib/semestres/dados"
import { paraResultado } from "@/lib/server/resultado"

export const metadata: Metadata = {
  title: "Preparar semestre",
}

type Props = { params: Promise<{ codigo: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

const acoes = { alterar: alterarSemestreAction, herdar: herdarAction }

export default function PrepararSemestrePage({ params, searchParams }: Props) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      {/* O código da URL e o banco só chegam na requisição. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Lendo o semestre anterior…</p>}>
        <Preparacao params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function Preparacao({ params, searchParams }: Props) {
  const codigo = decodeURIComponent((await params).codigo)
  const { origem } = await searchParams
  const origemId = typeof origem === "string" && /^\d+$/.test(origem) ? Number(origem) : undefined
  let dados: Awaited<ReturnType<typeof lerPreparacao>> = null
  let erro: string | undefined
  try {
    dados = await lerPreparacao(codigo, origemId)
  } catch (falha) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(falha)
    erro = paraResultado(falha).motivo
  }

  return (
    <>
      <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">Preparar semestre {codigo}</h1>
      {dados ? (
        <PreparationWizard
          destino={{
            id: dados.destino.id,
            codigo: dados.destino.codigo,
            inicio: dados.destino.inicio,
            fim: dados.destino.fim,
            anoLetivo: dados.destino.anoLetivo?.nome ?? null,
          }}
          previa={dados.previa}
          acoes={acoes}
        />
      ) : (
        <Notice tom={erro ? "critico" : "atencao"} titulo={erro ? "Não deu para preparar o semestre." : `O ${codigo} não está em preparação.`}>
          {erro ?? "Só o semestre em preparação se prepara."}{" "}
          <Link href="/preparacao/semestres" className="underline">
            Voltar a Semestres
          </Link>
        </Notice>
      )}
    </>
  )
}
