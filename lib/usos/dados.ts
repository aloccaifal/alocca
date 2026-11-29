import "server-only"

import type { alocacao } from "@aloca/contracts"
import { listarDestinacoes, listarUsosFixos } from "@aloca/services"

import { contextoDoUsuario, semestreDaTelaId } from "@/lib/server/contexto"

/** Os usos fixos não letivos e as destinações do semestre da tela, com o id dele (a importação pede). */
export async function lerUsosEDestinacoes(): Promise<{ semestreId: number; usos: alocacao.UsoFixo[]; destinacoes: alocacao.Destinacao[] }> {
  const ctx = await contextoDoUsuario()
  const semestreId = await semestreDaTelaId(ctx)
  const [usos, destinacoes] = await Promise.all([listarUsosFixos(ctx, { semestreId }), listarDestinacoes(ctx, { semestreId })])
  return { semestreId, usos: usos.itens, destinacoes: destinacoes.itens }
}
