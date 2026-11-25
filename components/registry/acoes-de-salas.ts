import type * as acoesDoServidor from "@/lib/salas/actions"

/**
 * As Server Actions de salas e blocos, no formato em que a página as entrega às abas.
 * Só tipos: este módulo não puxa o código do servidor para o cliente.
 */
export type AcoesDeSalas = {
  incluirSala: typeof acoesDoServidor.incluirSalaAction
  alterarSala: typeof acoesDoServidor.alterarSalaAction
  desativarSala: typeof acoesDoServidor.desativarSalaAction
  reativarSala: typeof acoesDoServidor.reativarSalaAction
  incluirBloco: typeof acoesDoServidor.incluirBlocoAction
  renomearBloco: typeof acoesDoServidor.renomearBlocoAction
  excluirBloco: typeof acoesDoServidor.excluirBlocoAction
  marcarIndisponibilidade: typeof acoesDoServidor.marcarIndisponibilidadeAction
  encerrarIndisponibilidade: typeof acoesDoServidor.encerrarIndisponibilidadeAction
  previaDaIndisponibilidade: typeof acoesDoServidor.previaDaIndisponibilidadeAction
  vistoriasDaSala: typeof acoesDoServidor.vistoriasDaSalaAction
  historicoDaSala: typeof acoesDoServidor.historicoDaSalaAction
}
