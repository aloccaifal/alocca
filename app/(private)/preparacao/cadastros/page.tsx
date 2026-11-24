import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import { RegistryPanel } from "@/components/registry/registry-panel"
import { explicacoesCadastro } from "@/components/registry/registry-data"
import type { AcoesDeSalas } from "@/components/registry/acoes-de-salas"
import {
  alterarSalaAction,
  desativarSalaAction,
  encerrarIndisponibilidadeAction,
  excluirBlocoAction,
  incluirBlocoAction,
  incluirSalaAction,
  marcarIndisponibilidadeAction,
  previaDaIndisponibilidadeAction,
  vistoriasDaSalaAction,
  reativarSalaAction,
  renomearBlocoAction,
} from "@/lib/salas/actions"
import { lerCadastroDeSalas } from "@/lib/salas/dados"
import { lerSemestreDeTrabalho } from "@/lib/server/contexto"
import { hoje } from "@/lib/server/hoje"
import { paraResultado } from "@/lib/server/resultado"

const acoes: AcoesDeSalas = {
  incluirSala: incluirSalaAction,
  alterarSala: alterarSalaAction,
  desativarSala: desativarSalaAction,
  reativarSala: reativarSalaAction,
  incluirBloco: incluirBlocoAction,
  renomearBloco: renomearBlocoAction,
  excluirBloco: excluirBlocoAction,
  marcarIndisponibilidade: marcarIndisponibilidadeAction,
  encerrarIndisponibilidade: encerrarIndisponibilidadeAction,
  previaDaIndisponibilidade: previaDaIndisponibilidadeAction,
  vistoriasDaSala: vistoriasDaSalaAction,
}

export const metadata: Metadata = {
  title: "Cadastros",
}

export default function RegistryPage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string }>
}) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Cadastros
            <InfoNote assunto="cadastros" texto={explicacoesCadastro.salas} />
          </h1>
          <p className="max-w-[640px] pt-1 text-sm text-muted-foreground">
            Dados de base do campus usados na alocação e nas reservas.
          </p>
        </div>
      </div>

      {/* O searchParams e o banco só chegam na requisição. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando os cadastros…</p>}>
        <PainelDeCadastros searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function PainelDeCadastros({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { aba } = await searchParams
  let dados: Awaited<ReturnType<typeof lerCadastroDeSalas>> = { salas: [], blocos: [] }
  let erroDeLeitura: string | undefined
  let periodo: { inicio: string; fim: string; hoje: string } | null = null
  try {
    dados = await lerCadastroDeSalas()
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    erroDeLeitura = paraResultado(erro).motivo
  }
  try {
    // Sem semestre de trabalho, os cadastros abrem do mesmo jeito; só a janela da indisponibilidade fica sem limite.
    const { inicio, fim } = await lerSemestreDeTrabalho()
    periodo = { inicio, fim, hoje: hoje() }
  } catch (erro) {
    unstable_rethrow(erro)
  }
  return <RegistryPanel abaInicial={aba} salas={dados.salas} blocos={dados.blocos} acoes={acoes} erroDeLeitura={erroDeLeitura} periodo={periodo} />
}
