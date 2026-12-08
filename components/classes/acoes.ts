import type { alocacao, historico, ListaPaginada } from "@aloca/contracts"

import type { Resultado } from "@/lib/server/resultado"

/**
 * A aula como a tela a manda gravar, já nos ids do banco. Sem `disciplinaTurmaId`, a
 * disciplina entra na turma primeiro; sem `aulaId`, a aula é nova.
 */
export type PropostaDoBanco = {
  turmaId: number
  aulaId?: number
  disciplinaTurmaId?: number
  disciplina: string
  docentes: string[]
  diaSemana: number
  faixaIds: number[]
  laboratorioNoHorario?: string | null
}

/**
 * As Server Actions da página da turma, no formato em que a página as entrega ao detalhe.
 * Só tipos: este módulo não puxa o código do servidor para o cliente.
 */
export type AcoesDaTurma = {
  registrarEstimativa: (e: alocacao.RegistrarEstimativa) => Promise<Resultado<alocacao.TurmaDetalhada>>
  ajustarSalaDaDisciplina: (e: alocacao.AjustarSalaDaDisciplina) => Promise<Resultado<alocacao.SalaGravada>>
  /** Sem `aPartirDe`, a prévia diz a primeira data em que o ajuste pode valer (RF086). */
  previaDoAjuste: (e: Omit<alocacao.AjustarSalaDaDisciplina, "confirmarCapacidade">) => Promise<Resultado<alocacao.PreviaDaSala>>
  /** As salas para o ajuste, na ordem das sugestões, com o motivo da posição (RF043, RN29). */
  salasParaAjuste: (e: alocacao.SalasParaAjuste) => Promise<Resultado<alocacao.Sugestoes>>
  salvarAula: (p: PropostaDoBanco) => Promise<Resultado<{ motivoSemSala: alocacao.MotivoSemSala | null }>>
  excluirAula: (aulaId: number) => Promise<Resultado<void>>
  alterarDisciplina: (e: alocacao.AlterarDisciplina) => Promise<Resultado<alocacao.TurmaDetalhada>>
  excluirDisciplina: (id: number) => Promise<Resultado<alocacao.TurmaDetalhada>>
  /** Devolve o endereço da turma, que muda com o nome. */
  alterarTurma: (e: alocacao.AlterarTurma) => Promise<Resultado<{ href: string }>>
  /** Deu certo, a tela segue para a lista de turmas. */
  excluirTurma: (id: number) => Promise<Resultado<void>>
  historicoDaTurma: (id: number) => Promise<Resultado<ListaPaginada<historico.EntradaDoHistorico>>>
}
