import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { TooltipProvider } from "@/components/ui/tooltip"

import { filtrosDoHistorico } from "@/components/users/history-filters"
import { HistoryTab } from "@/components/users/history-tab"
import { UsersPanel } from "@/components/users/users-panel"
import { lerHistorico } from "@/lib/historico/dados"
import { paraResultado } from "@/lib/server/resultado"

export const metadata: Metadata = {
  title: "Usuários e papéis",
}

type Busca = Record<string, string | string[] | undefined>

export default function UsersPage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider>
        {/*
         * O searchParams só chega na requisição. Até lá, o painel na aba padrão
         * segura o lugar, igual à tela aberta sem ?aba, para não piscar.
         */}
        <Suspense fallback={<UsersPanel />}>
          {searchParams.then((busca) => (
            <UsersPanel
              abaInicial={Array.isArray(busca.aba) ? busca.aba[0] : busca.aba}
              historico={
                <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando o histórico…</p>}>
                  <Historico busca={busca} />
                </Suspense>
              }
            />
          ))}
        </Suspense>
      </TooltipProvider>
    </div>
  )
}

/** O histórico de alterações vem do banco, com os filtros da URL (UC50). */
async function Historico({ busca }: { busca: Busca }) {
  const filtros = filtrosDoHistorico(busca)
  let lido: Awaited<ReturnType<typeof lerHistorico>> | null = null
  let erro: string | undefined
  try {
    lido = await lerHistorico(filtros)
  } catch (falha) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(falha)
    erro = paraResultado(falha).motivo
  }
  return <HistoryTab filtros={filtros} lista={lido?.lista ?? null} usuarios={lido?.usuarios ?? []} erro={erro} />
}
