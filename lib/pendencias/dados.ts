import "server-only"

import type { alocacao } from "@aloca/contracts"
import { listarTurmas, pendenciasDoSemestre } from "@aloca/services"
import { unstable_rethrow } from "next/navigation"
import { cache } from "react"

import { pendenciaDaTela, type PendenciasDaTela } from "@/components/backlog/server-adapter"
import { contextoDoUsuario, semestreDeTrabalhoId } from "@/lib/server/contexto"
import { paraResultado } from "@/lib/server/resultado"

/**
 * As pendências do semestre de trabalho, calculadas pelo serviço a cada leitura. Numa mesma
 * requisição o layout (contagem do menu) e a página leem uma vez só (`cache`).
 */
export const lerPendencias = cache(async (): Promise<alocacao.Pendencia[]> => {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDeTrabalhoId(ctx)
  const { itens } = await pendenciasDoSemestre(ctx, { semestreId })
  return itens
})

/** As turmas do semestre só com id e nome: ligam as aulas do PDF que a importação não gravou. */
async function lerTurmasDoVinculo() {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDeTrabalhoId(ctx)
  const { itens } = await listarTurmas(ctx, { semestreId })
  return itens.map(({ id, nome }) => ({ id, nome }))
}

/** Para a tela de pendências e a home. Nunca lança erro do serviço: devolve o motivo (sem permissão, por exemplo). */
export const lerPendenciasDaTela = cache(async (): Promise<PendenciasDaTela> => {
  try {
    const [pendencias, turmas] = await Promise.all([lerPendencias(), lerTurmasDoVinculo()])
    return { pendencias: pendencias.map(pendenciaDaTela), turmas }
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    return { pendencias: [], turmas: [], erroDeLeitura: paraResultado(erro).motivo }
  }
})

/** A contagem do menu; `undefined` quando não dá para ler (sem permissão, banco fora): o menu fica sem número. */
export async function lerTotalDePendencias(): Promise<number | undefined> {
  try {
    return (await lerPendencias()).length
  } catch (erro) {
    unstable_rethrow(erro)
    // Um erro inesperado ainda vai para o log; o menu só não mostra o número.
    paraResultado(erro)
    return undefined
  }
}
