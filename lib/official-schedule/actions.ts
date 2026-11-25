"use server"

import type { horario } from "@aloca/contracts"
import { importarHorarioOficial, lerPlanilhaDoHorario, previaDaNovaVersao } from "@aloca/services"

import { semestreDaTelaId } from "@/lib/server/contexto"
import { executarAcao } from "@/lib/server/resultado"

/**
 * Grava uma importação como versão nova do horário oficial. O serviço valida a entrada e as regras; a
 * recusa volta como motivo, e só a falha do banco volta marcada como `interna`.
 */
export async function importarHorarioAction(payload: horario.ImportacaoDoHorario) {
  return executarAcao((ctx) => importarHorarioOficial(ctx, payload))
}


/** A mesma importação, sem gravar (RN43): as mudanças, os conflitos e as aulas que não entram. Consulta. */
export async function previaDaNovaVersaoAction(payload: horario.ImportacaoDoHorario) {
  return executarAcao((ctx) => previaDaNovaVersao(ctx, payload), () => {})
}

/**
 * Lê a planilha do horário no servidor, como o leitor do PDF lê: as aulas que entram e as linhas com
 * problema (RF025). Não grava; a importação vem depois da prévia.
 */
export async function lerPlanilhaDoHorarioAction(dados: FormData) {
  return executarAcao(async (ctx) => lerPlanilhaDoHorario(ctx, { semestreId: await semestreDaTelaId(ctx), arquivo: dados.get("arquivo") as File }), () => {})
}
