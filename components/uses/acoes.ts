import type { alocacao } from "@aloca/contracts"

import type { AcoesDaImportacao } from "@/components/import/service-import-dialog"
import type { Resultado } from "@/lib/server/resultado"

/**
 * As Server Actions da página de usos fixos e destinações, no formato em que a página as entrega ao
 * painel. O semestre é o de trabalho e quem completa é a ação. Só tipos: este módulo não puxa o código
 * do servidor para o cliente.
 */
export type AcoesDeUsos = {
  registrarUso: (e: { salaId: number; turnoId: number; atividade: string }) => Promise<Resultado<alocacao.UsoFixo>>
  destinar: (e: { salaId: number; turnoId: number; cursoId: number }) => Promise<Resultado<alocacao.Destinacao>>
  removerUso: (id: number) => Promise<Resultado<void>>
  removerDestinacao: (id: number) => Promise<Resultado<void>>
  /** A planilha modelo de usos fixos e destinações (RF088), do semestre da tela. */
  importacao: AcoesDaImportacao
}
