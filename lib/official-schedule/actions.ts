"use server"

import type { horario } from "@aloca/contracts"
import { importarHorarioOficial, lerHorarioOficial, listarVersoesDoHorario } from "@aloca/services"

import { semestreDeTrabalho } from "@/lib/server/contexto"
import { executarAcao } from "@/lib/server/resultado"

/**
 * Grava uma importação como versão nova do horário oficial. O serviço valida a entrada e as regras; a
 * recusa volta como motivo, e só a falha do banco volta marcada como `interna`.
 */
export async function importarHorarioAction(payload: horario.ImportacaoDoHorario) {
  return executarAcao((ctx) => importarHorarioOficial(ctx, payload))
}

/** O horário que vale hoje no semestre de trabalho, com as versões já importadas. É consulta: não atualiza a tela. */
export async function lerHorarioDoBancoAction() {
  return executarAcao(async (ctx) => {
    const { codigo } = await semestreDeTrabalho(ctx)
    const [horario, versoes] = await Promise.all([
      lerHorarioOficial(ctx, { semestre: codigo }),
      listarVersoesDoHorario(ctx, { semestre: codigo }),
    ])
    return { horario, versoes }
  }, () => {})
}
