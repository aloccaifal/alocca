import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { TooltipProvider } from "@/components/ui/tooltip"

import { filtrosDoHistorico } from "@/components/users/history-filters"
import { HistoryTab } from "@/components/users/history-tab"
import { UsersPanel } from "@/components/users/users-panel"
import { Notice } from "@/components/shared/notice"
import { importarAction, previaDaImportacaoAction } from "@/lib/cadastros/actions"
import { lerHistorico } from "@/lib/historico/dados"
import {
  alterarPapelAction,
  alterarUsuarioAction,
  definirPermissaoAction,
  desativarUsuarioAction,
  excluirPapelAction,
  incluirPapelAction,
  incluirUsuarioAction,
  reativarUsuarioAction,
  redefinirSenhaAction,
} from "@/lib/usuarios/actions"
import { lerUsuariosEPapeis } from "@/lib/usuarios/dados"
import { paraResultado } from "@/lib/server/resultado"

export const metadata: Metadata = {
  title: "Usuários e papéis",
}

type Busca = Record<string, string | string[] | undefined>

const acoes = {
  incluirUsuario: incluirUsuarioAction,
  alterarUsuario: alterarUsuarioAction,
  desativarUsuario: desativarUsuarioAction,
  reativarUsuario: reativarUsuarioAction,
  redefinirSenha: redefinirSenhaAction,
  incluirPapel: incluirPapelAction,
  alterarPapel: alterarPapelAction,
  excluirPapel: excluirPapelAction,
  definirPermissao: definirPermissaoAction,
  importacao: { previa: previaDaImportacaoAction, importar: importarAction },
}

export default function UsersPage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider>
        {/*
         * O searchParams só chega na requisição. Até lá, o painel na aba padrão
         * segura o lugar, igual à tela aberta sem ?aba, para não piscar.
         */}
        <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando os usuários…</p>}>
          <Usuarios searchParams={searchParams} />
        </Suspense>
      </TooltipProvider>
    </div>
  )
}

/** Os usuários e os papéis vêm do banco; o histórico, também, num Suspense próprio. */
async function Usuarios({ searchParams }: { searchParams: Promise<Busca> }) {
  const busca = await searchParams
  let dados: Awaited<ReturnType<typeof lerUsuariosEPapeis>> = null
  let erro: string | undefined
  try {
    dados = await lerUsuariosEPapeis()
  } catch (falha) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(falha)
    erro = paraResultado(falha).motivo
  }
  if (erro) {
    return (
      <Notice tom="critico" titulo="Não deu para abrir os usuários.">
        {erro}
      </Notice>
    )
  }
  return (
    <UsersPanel
      abaInicial={Array.isArray(busca.aba) ? busca.aba[0] : busca.aba}
      dados={dados}
      acoes={acoes}
      historico={
        <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando o histórico…</p>}>
          <Historico busca={busca} />
        </Suspense>
      }
    />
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
