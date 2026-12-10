/**
 * Salas livres (UC30; RF010, RF070, RF071; RN11, RN12, RN32, RN34, RN36).
 *
 * Livre é a sala ativa sem uso nas faixas pedidas, em cada data: conta a
 * agenda de `uso_da_sala`, com as exceções, as trocas, os remanejamentos, as
 * reservas, a indisponibilidade e os dias sem aula. A sala da turma que está
 * no laboratório, ou fora da sala, fica livre nessas faixas (RF010).
 *
 * As cadeiras pedidas (RF070) tiram da lista a sala menor; a sala de
 * capacidade desconhecida fica, no fim, porque desconhecida não é zero (RN10).
 */
import { type Executor, usosDasSalas } from "@aloca/database"
import { disponibilidade as c } from "@aloca/contracts"

import { RegraRecusada } from "../errors"
import { consulta } from "../operation"
import { itensFuncionando } from "../allocation/candidates"
import { lerSemestre } from "../allocation/periods"
import { agendaDasSalas } from "./agenda"
import {
  datasDoPeriodo,
  diasSemAulaEntre,
  emBr,
  faixaResumida,
  lerFaixas,
  porCapacidade,
  salaDaAgenda,
  type SalaComSituacao,
  salasDaAgenda,
} from "./common"
import { chegadasNaData, ocorrenciasNaData } from "./occurrences"

const MOTIVO_DA_LIBERACAO: Readonly<Record<c.LiberacaoNaAgenda["tipo"], c.MotivoDaFaixaLivre>> = {
  turma_fora: "excecao",
  aula_nao_ocorre: "excecao",
  troca_na_data: "troca_na_data",
  remanejamento: "remanejamento",
  aula_vaga: "aula_vaga",
  turma_fora_da_sala: "turma_fora_da_sala",
}

/** As salas livres em todas as datas e faixas, dentre as dadas. */
export async function salasLivresEm(db: Executor, salas: readonly SalaComSituacao[], datas: readonly string[], faixaIds: readonly number[]) {
  if (datas.length === 0) return []
  const deData = new Set(datas)
  const deFaixa = new Set(faixaIds)
  const de = datas.reduce((m, d) => (d < m ? d : m), datas[0])
  const ate = datas.reduce((m, d) => (d > m ? d : m), datas[0])
  // Uma consulta para todas as salas, e não uma por sala (RNF017).
  const usosPorSala = await usosDasSalas(db, salas.map((s) => s.id), de, ate)
  return salas.filter((sala) => !usosPorSala.get(sala.id)!.some((u) => deData.has(u.data) && deFaixa.has(u.faixaHorarioId)))
}

/** Salas livres numa data (RF071) ou num período (RF070), com os filtros da busca. */
export const salasLivres = consulta({
  area: "disponibilidade_e_reservas",
  entrada: c.salasLivres,
  async executar(ctx, pedido): Promise<c.SalasLivres> {
    const faixas = await lerFaixas(ctx.db, { ids: pedido.faixaIds })
    if (faixas.length !== pedido.faixaIds.length) throw new RegraRecusada("Uma das faixas de horário não existe mais. Atualize a tela e tente de novo.")
    const semestreIds = [...new Set(faixas.map((f) => f.semestreId))]
    if (semestreIds.length > 1) throw new RegraRecusada("As faixas de horário são de semestres diferentes. Escolha as faixas de um semestre só.")
    const semestre = await lerSemestre(ctx.db, semestreIds[0])

    const datas = pedido.data ? [pedido.data] : datasDoPeriodo(pedido.de!, pedido.ate!, pedido.diaSemana)
    if (datas.length === 0) throw new RegraRecusada("O período não tem nenhuma data desse dia da semana.")
    if (datas.some((d) => d < semestre.inicio || d > semestre.fim)) {
      throw new RegraRecusada(
        `As datas precisam ficar no semestre ${semestre.codigo}, de ${emBr(semestre.inicio)} a ${emBr(semestre.fim)}, como as faixas de horário.`,
      )
    }

    const cadeiras = pedido.cadeiras
    let candidatas = (await salasDaAgenda(ctx.db, { blocoId: pedido.blocoId, tipo: pedido.tipo })).filter(
      (s) => !s.desativada && (cadeiras === undefined || s.capacidade === null || s.capacidade >= cadeiras),
    )
    if (pedido.itens.length && candidatas.length) {
      const { porSala } = await itensFuncionando(ctx.db, candidatas.map((s) => s.id))
      const pedidos = pedido.itens.map((i) => i.toLowerCase())
      candidatas = candidatas.filter((s) => pedidos.every((item) => porSala.get(s.id)?.has(item)))
    }
    const livres = await salasLivresEm(ctx.db, candidatas, datas, pedido.faixaIds)

    // Na busca por data, o motivo de cada faixa estar livre, como no protótipo.
    const motivos = new Map<number, c.MotivoDaFaixaLivre[]>()
    if (pedido.data && livres.length) {
      const dados = await ocorrenciasNaData(ctx.db, pedido.data)
      const celulas = await agendaDasSalas(ctx.db, pedido.data, livres, faixas, dados, await chegadasNaData(ctx.db, pedido.data))
      for (const sala of livres) {
        const daSala = celulas
          .get(sala.id)!
          .map((celula): c.MotivoDaFaixaLivre =>
            dados.diaSemAula ? "dia_sem_aula" : celula.livrePor[0] ? MOTIVO_DA_LIBERACAO[celula.livrePor[0].tipo] : "livre",
          )
        motivos.set(sala.id, [...new Set(daSala)])
      }
    }

    const semAula = await diasSemAulaEntre(ctx.db, datas[0], datas.at(-1)!)
    const participantes = pedido.participantes ?? cadeiras ?? null
    return {
      datas,
      diasSemAula: datas.filter((d) => semAula.has(d)).map((d) => ({ data: d, motivo: semAula.get(d)! })),
      faixas: faixas.map(faixaResumida),
      salas: [...livres].sort(porCapacidade(participantes)).map((s) => ({
        sala: salaDaAgenda(s),
        cabe: participantes === null || s.capacidade === null ? null : s.capacidade >= participantes,
        motivos: motivos.get(s.id) ?? [],
      })),
    }
  },
})
