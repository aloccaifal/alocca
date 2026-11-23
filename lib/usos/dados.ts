import "server-only"

import type { alocacao } from "@aloca/contracts"
import { listarDestinacoes, listarUsosFixos } from "@aloca/services"

import { contextoDoUsuario, semestreDeTrabalhoId } from "@/lib/server/contexto"

/** Os usos fixos não letivos e as destinações do semestre de trabalho. */
export async function lerUsosEDestinacoes(): Promise<{ usos: alocacao.UsoFixo[]; destinacoes: alocacao.Destinacao[] }> {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDeTrabalhoId(ctx)
  const [usos, destinacoes] = await Promise.all([listarUsosFixos(ctx, { semestreId }), listarDestinacoes(ctx, { semestreId })])
  return { usos: usos.itens, destinacoes: destinacoes.itens }
}
