import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import { ClassesPanel } from "@/components/classes/panel"
import { situacaoDaBusca } from "@/components/classes/logic"
import { explicacaoTurmas } from "@/components/classes/classes-data"
import { ImportarEstimativasButton } from "@/components/classes/import-estimates-button"
import { NovaTurmaButton } from "@/components/classes/new-class-button"
import { LimiteDaSobra } from "@/components/classes/spare-seats-limit"
import { TooltipProvider } from "@/components/ui/tooltip"
import { alterarLimiteDaSobraAction, incluirTurmaAction } from "@/lib/turmas/actions"
import { lerCursos, lerLimiteDaSobra, lerTurmasDoSemestre, lerTurnos } from "@/lib/turmas/dados"
import { paraResultado } from "@/lib/server/resultado"

export const metadata: Metadata = {
  title: "Turmas",
}

type Busca = { situacao?: string | string[] }

export default function ClassesPage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider delayDuration={200}>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex flex-col">
            <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
              Turmas do semestre
              <InfoNote assunto="turma" texto={explicacaoTurmas} />
            </h1>
            <p className="max-w-[600px] pt-1 text-sm text-muted-foreground">
              Atribua a sala de referência de cada turma no seu turno. As aulas
              da turma herdam a sala, exceto laboratórios e disciplinas fora da
              sala. As turmas vêm do horário oficial; as que chegarem depois
              podem ser incluídas aqui.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Suspense fallback={null}>
              <LimiteDaSobraDaPagina />
            </Suspense>
            <Suspense fallback={null}>
              <ImportarEstimativas />
            </Suspense>
            <Suspense fallback={null}>
              <NovaTurma />
            </Suspense>
          </div>
        </div>

        {/* O banco só responde na requisição. */}
        <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando as turmas…</p>}>
          <PainelDeTurmas searchParams={searchParams} />
        </Suspense>
      </TooltipProvider>
    </div>
  )
}

/** `?situacao=` vem dos números da Início (RF059): a lista abre já filtrada. */
async function PainelDeTurmas({ searchParams }: { searchParams: Promise<Busca> }) {
  const situacao = situacaoDaBusca((await searchParams).situacao)
  let turmas: Awaited<ReturnType<typeof lerTurmasDoSemestre>> = []
  let erroDeLeitura: string | undefined
  try {
    turmas = await lerTurmasDoSemestre()
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    erroDeLeitura = paraResultado(erro).motivo
  }
  // A `key` refaz o painel quando outro número da Início troca a situação da URL.
  return <ClassesPanel key={situacao ?? ""} turmas={turmas} erroDeLeitura={erroDeLeitura} situacaoInicial={situacao} />
}

/** O limite da sobra de cadeiras (RF052): sem a leitura, a página segue sem ele. */
async function LimiteDaSobraDaPagina() {
  let limite: Awaited<ReturnType<typeof lerLimiteDaSobra>>
  try {
    limite = await lerLimiteDaSobra()
  } catch (erro) {
    unstable_rethrow(erro)
    return null
  }
  return <LimiteDaSobra percentual={limite.percentual} podeAlterar={limite.podeAlterar} alterar={alterarLimiteDaSobraAction} />
}

async function ImportarEstimativas() {
  let turmas: { id: number; nome: string }[] = []
  try {
    turmas = (await lerTurmasDoSemestre()).map(({ id, nome }) => ({ id, nome }))
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; sem as turmas, a prévia recusa todas as linhas.
    unstable_rethrow(erro)
  }
  return <ImportarEstimativasButton turmas={turmas} />
}

async function NovaTurma() {
  let cursos: Awaited<ReturnType<typeof lerCursos>> = []
  let turnos: Awaited<ReturnType<typeof lerTurnos>> = []
  try {
    ;[cursos, turnos] = await Promise.all([lerCursos(), lerTurnos()])
  } catch (erro) {
    unstable_rethrow(erro)
    // Sem a lista não há o que escolher; o painel ao lado já mostra o motivo.
    return null
  }
  return <NovaTurmaButton cursos={cursos} turnos={turnos} incluir={incluirTurmaAction} />
}
