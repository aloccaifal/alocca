import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { SemestersScreen } from "@/components/semesters/semesters-screen"
import { Notice } from "@/components/shared/notice"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  alterarSemestreAction,
  desfazerAnoLetivoAction,
  desmarcarDiaSemAulaAction,
  excluirSemestreAction,
  formarAnoLetivoAction,
  herdarAction,
  incluirSemestreAction,
  marcarDiaSemAulaAction,
  previaDaHerancaAction,
  reabrirSemestreAction,
  tornarSemestreDeTrabalhoAction,
} from "@/lib/semestres/actions"
import { importarAction, previaDaImportacaoAction } from "@/lib/cadastros/actions"
import { lerSemestres } from "@/lib/semestres/dados"
import { hoje } from "@/lib/server/hoje"
import { paraResultado } from "@/lib/server/resultado"

export const metadata: Metadata = {
  title: "Semestres",
}

type Busca = Record<string, string | string[] | undefined>

const acoes = {
  incluir: incluirSemestreAction,
  alterar: alterarSemestreAction,
  excluir: excluirSemestreAction,
  formarAnoLetivo: formarAnoLetivoAction,
  desfazerAnoLetivo: desfazerAnoLetivoAction,
  tornarDeTrabalho: tornarSemestreDeTrabalhoAction,
  reabrir: reabrirSemestreAction,
  marcarDia: marcarDiaSemAulaAction,
  desmarcarDia: desmarcarDiaSemAulaAction,
  previaDaHeranca: previaDaHerancaAction,
  herdar: herdarAction,
  importacao: { previa: previaDaImportacaoAction, importar: importarAction },
}

export default function SemestresPage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider>
        {/* O banco e o searchParams só chegam na requisição. */}
        <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando os semestres…</p>}>
          <Semestres searchParams={searchParams} />
        </Suspense>
      </TooltipProvider>
    </div>
  )
}

async function Semestres({ searchParams }: { searchParams: Promise<Busca> }) {
  const { semestre } = await searchParams
  const texto = Array.isArray(semestre) ? semestre[0] : semestre
  const escolhido = texto && /^\d+$/.test(texto) ? Number(texto) : undefined

  let dados: Awaited<ReturnType<typeof lerSemestres>> | null = null
  let erro: string | undefined
  try {
    dados = await lerSemestres(escolhido)
  } catch (falha) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(falha)
    erro = paraResultado(falha).motivo
  }
  if (!dados) {
    return (
      <Notice tom="critico" titulo="Não deu para abrir os semestres.">
        {erro}
      </Notice>
    )
  }
  return <SemestersScreen semestres={dados.semestres} dias={dados.dias} diasDe={dados.diasDe} hoje={hoje()} acoes={acoes} />
}
