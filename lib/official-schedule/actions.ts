"use server"

import type { horario } from "@aloca/contracts"
import { importarHorarioOficial, lerHorarioOficial, listarVersoesDoHorario } from "@aloca/services"

import { SEMESTRE_DE_TRABALHO } from "@/components/semesters/semester-data"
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
    const [horario, versoes] = await Promise.all([
      lerHorarioOficial(ctx, { semestre: SEMESTRE_DE_TRABALHO }),
      listarVersoesDoHorario(ctx, { semestre: SEMESTRE_DE_TRABALHO }),
    ])
    return { horario, versoes }
  }, () => {})
}
