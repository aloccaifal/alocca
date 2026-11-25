import type { alocacao } from "@aloca/contracts"
import type { Metadata } from "next"
import { notFound, redirect, unstable_rethrow } from "next/navigation"

import type { AcoesDaAlocacao } from "@/components/allocation/acoes"
import { buscaDosFiltros, filtrosDaBusca } from "@/components/allocation/filtros"
import { AllocationPanel, type OpcoesDosFiltros } from "@/components/allocation/panel"
import { codigoDaTurma } from "@/components/classes/logic"
import { Notice } from "@/components/shared/notice"
import { lerCadastroDeSalas, lerItensDeVistoria } from "@/lib/salas/dados"
import { alocarSalaAction, previaAction, trocarSalaAction } from "@/lib/turmas/actions"
import { lerSugestoes, lerTurmaDetalhada } from "@/lib/turmas/dados"
import { hrefDaTurma, idDaRota, resolverRota } from "@/lib/turmas/url"
import { paraResultado } from "@/lib/server/resultado"

type Props = {
  params: Promise<{ turma: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const acoes: AcoesDaAlocacao = { previa: previaAction, alocar: alocarSalaAction, trocar: trocarSalaAction }

/** Os blocos que têm sala e os itens do formulário de vistoria, para os filtros. */
async function lerOpcoes(): Promise<OpcoesDosFiltros> {
  const [{ blocos }, itens] = await Promise.all([lerCadastroDeSalas(), lerItensDeVistoria()])
  return { blocos: blocos.filter((b) => b.salas > 0).map(({ id, sigla, nome }) => ({ id, sigla, nome })), itens }
}

function Falha({ titulo, erro }: { titulo: string; erro: unknown }) {
  return (
    <div className="flex flex-1 flex-col px-7 py-6">
      <Notice tom="critico" titulo={titulo}>
        {paraResultado(erro).motivo}
      </Notice>
    </div>
  )
}

export async function generateMetadata({ params }: { params: Props["params"] }): Promise<Metadata> {
  const { turma: param } = await params
  const id = idDaRota(param)
  try {
    const turma = id === null ? null : await lerTurmaDetalhada(id)
    if (!turma) return { title: "Alocação" }
    return { title: `${turma.salaReferencia ? "Troca de sala" : "Alocação"} da ${codigoDaTurma(turma.nome)}` }
  } catch (erro) {
    unstable_rethrow(erro)
    return { title: "Alocação" }
  }
}

/*
  Como a página da turma: o id decide, o slug só se corrige, e o loading.tsx do segmento é a
  fronteira de Suspense. Os filtros vêm da URL e vão ao serviço, que ordena as salas.
*/
export default async function AlocarTurmaPage({ params, searchParams }: Props) {
  const { turma: param } = await params
  const id = idDaRota(param)
  if (id === null) notFound()
  const filtros = filtrosDaBusca(await searchParams)
  // As opções dos filtros não dependem da turma: começam já. O catch evita a rejeição solta
  // se a página sair antes (404, redirect); o erro volta no await lá embaixo.
  const opcoesPedidas = lerOpcoes()
  opcoesPedidas.catch(() => {})

  let turma: alocacao.TurmaDetalhada | null
  try {
    turma = await lerTurmaDetalhada(id)
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    return <Falha titulo="Não deu para ler a turma." erro={erro} />
  }

  // Fora do try: notFound e redirect lançam, e o Next precisa recebê-los.
  const rota = resolverRota(param, turma)
  if (!turma || rota.tipo === "404") notFound()
  if (rota.tipo === "redirect") {
    const busca = buscaDosFiltros(filtros)
    redirect(`${hrefDaTurma(turma, "alocar")}${busca ? `?${busca}` : ""}`)
  }

  let sugestoes: alocacao.Sugestoes
  let opcoes: OpcoesDosFiltros
  try {
    ;[sugestoes, opcoes] = await Promise.all([lerSugestoes(turma.id, undefined, filtros), opcoesPedidas])
  } catch (erro) {
    unstable_rethrow(erro)
    return <Falha titulo="Não deu para ler as salas para a turma." erro={erro} />
  }

  return (
    <div className="flex flex-1 flex-col px-7 py-6">
      <AllocationPanel turma={turma} sugestoes={sugestoes} filtros={filtros} opcoes={opcoes} acoes={acoes} />
    </div>
  )
}
