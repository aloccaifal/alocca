"use server"

import type { alocacao } from "@aloca/contracts"
import { incluirTurma } from "@aloca/services"

import { semestreDeTrabalhoId } from "@/lib/server/contexto"
import { executarAcao, type Resultado } from "@/lib/server/resultado"

import { hrefDaTurma } from "./url"

/** Inclui a turma no semestre de trabalho e devolve o endereço dela, para a tela seguir até lá. */
export async function incluirTurmaAction(
  entrada: Omit<alocacao.IncluirTurma, "semestreId">,
): Promise<Resultado<{ href: string }>> {
  return executarAcao(async (ctx) => {
    const semestreId = await semestreDeTrabalhoId(ctx)
    const turma = await incluirTurma(ctx, { ...entrada, semestreId })
    return { href: hrefDaTurma(turma) }
  })
}
