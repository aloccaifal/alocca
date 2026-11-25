import "server-only"

import { cookies } from "next/headers"
import { cache } from "react"

import type { semestres } from "@aloca/contracts"
import { banco } from "@aloca/database"
import { type Contexto, criarContexto, listarSemestres, NaoEncontrado } from "@aloca/services"

import { usuarioAtual } from "@/lib/session"

/**
 * O contexto de quem está logado, para os serviços checarem a permissão. Lido uma vez por
 * requisição (`cache`): as permissões vêm do banco, e uma página chama vários loaders. Fora da
 * renderização (nas actions) o `cache` não guarda nada, e cada chamada lê de novo.
 */
export const contextoDoUsuario = cache(async (): Promise<Contexto> => {
  const usuario = await usuarioAtual()
  return criarContexto(banco(), usuario.id)
})

/**
 * Os semestres do banco, uma vez por contexto: com o contexto da requisição (`contextoDoUsuario`), os
 * loaders de uma mesma página leem a lista uma vez só.
 */
const semestresDoContexto = cache(async (ctx: Contexto) => (await listarSemestres(ctx, undefined)).itens)

/** O cookie com o semestre que a pessoa escolheu no cabeçalho, pelo id do banco. */
export const COOKIE_DO_SEMESTRE = "aloca-semestre"

export type SemestreDaTela = {
  id: number
  codigo: string
  inicio: string
  fim: string
  /** O ano letivo do técnico, como "2026.1/2026.2", quando o semestre já forma um. */
  anoLetivo: string | null
  situacao: semestres.Situacao
}

function resumo(s: semestres.SemestreDaLista): SemestreDaTela {
  return { id: s.id, codigo: s.codigo, inicio: s.inicio, fim: s.fim, anoLetivo: s.anoLetivo?.nome ?? null, situacao: s.situacao }
}

const SEM_TRABALHO = "Nenhum semestre de trabalho. Em Semestres, torne um semestre o de trabalho."

/**
 * O semestre que o banco marca como de trabalho. Os semestres são criados um por vez, e quem administra
 * escolhe qual é o de trabalho em Semestres.
 */
export async function semestreDeTrabalho(ctx: Contexto): Promise<SemestreDaTela> {
  const itens = await semestresDoContexto(ctx)
  const semestre = itens.find((s) => s.situacao === "de_trabalho")
  if (!semestre) throw new NaoEncontrado(SEM_TRABALHO)
  return resumo(semestre)
}

/**
 * O semestre que as telas mostram e editam: o que a pessoa escolheu no cabeçalho, ou, sem escolha (ou com
 * a escolha de um semestre que não existe mais), o de trabalho. O serviço continua dizendo o que se pode
 * mudar: o semestre encerrado fica só para consulta.
 */
export async function semestreDaTela(ctx: Contexto): Promise<SemestreDaTela> {
  const [itens, cookie] = await Promise.all([semestresDoContexto(ctx), cookies()])
  const escolha = cookie.get(COOKIE_DO_SEMESTRE)?.value
  const escolhido = escolha && /^\d+$/.test(escolha) ? itens.find((s) => s.id === Number(escolha)) : undefined
  const semestre = escolhido ?? itens.find((s) => s.situacao === "de_trabalho")
  if (!semestre) throw new NaoEncontrado(SEM_TRABALHO)
  return resumo(semestre)
}

/** O id, no banco, do semestre que a tela mostra. */
export async function semestreDaTelaId(ctx: Contexto): Promise<number> {
  return (await semestreDaTela(ctx)).id
}

/** O semestre da tela de quem está logado, lido uma vez por requisição, para as páginas. */
export const lerSemestreDaTela = cache(async (): Promise<SemestreDaTela> => semestreDaTela(await contextoDoUsuario()))

/** Os semestres do banco para o seletor do cabeçalho, do mais novo para o mais antigo. */
export const lerSemestresParaEscolher = cache(async () => {
  const itens = await semestresDoContexto(await contextoDoUsuario())
  return itens
    .map(({ id, codigo, situacao }) => ({ id, codigo, situacao }))
    .sort((a, b) => b.codigo.localeCompare(a.codigo))
})
