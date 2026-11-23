/**
 * Onde está a turma numa data (UC31; RF072; RN32, RN34, RN52).
 *
 * Para cada aula da turma na data: a sala da alocação, o laboratório, a
 * indicação de fora da sala, ou a eventualidade que a mudou. Entram também as
 * aulas remanejadas de outra data para esta.
 */
import { type Executor, schema } from "@aloca/database"
import { disponibilidade as c } from "@aloca/contracts"
import { eq } from "drizzle-orm"

import { hoje } from "../common"
import { RegraRecusada } from "../errors"
import { consulta } from "../operation"
import { lerTurma } from "../allocation/classes"
import { emBr, faixaResumida } from "./common"
import { chegadasNaData, type Ocorrencia, ocorrenciasNaData } from "./occurrences"

function situacaoDa(oc: Ocorrencia): c.SituacaoDaOcorrencia {
  switch (oc.eventualidade?.tipo) {
    case "turma_fora":
      return "turma_fora"
    case "aula_nao_ocorre":
      return "nao_ocorre"
    case "troca_na_data":
      return "troca_na_data"
    case "remanejamento":
      return "remanejada"
    default:
      return oc.salas.length ? "na_sala" : oc.foraDaSala ? "fora_da_sala" : "sem_sala"
  }
}

/**
 * Onde a turma está nas faixas da ocorrência: nenhuma sala quando a aula não
 * ocorre, a turma está fora ou a aula foi para outra data; a sala de destino na
 * troca de sala; senão, as salas da alocação.
 */
function salasDaOcorrencia(oc: Ocorrencia, situacao: c.SituacaoDaOcorrencia) {
  if (situacao === "nao_ocorre" || situacao === "turma_fora" || situacao === "remanejada") return []
  const ev = oc.eventualidade
  if (ev?.tipo === "troca_na_data" && ev.salaDestino) return [ev.salaDestino]
  return oc.salas.map((s) => ({ id: s.id, codigo: s.codigo }))
}

/** As ocorrências da turma na data, uma por aula e eventualidade, com as faixas juntas. */
export async function ocorrenciasDaTurma(db: Executor, turmaId: number, data: string) {
  const dados = await ocorrenciasNaData(db, data, { turmaIds: [turmaId] })
  const itens: c.OcorrenciaDaTurma[] = []
  const chave = (oc: Ocorrencia) => `${oc.aulaId}:${oc.eventualidade?.id ?? 0}`
  const chaves: string[] = []
  for (const oc of dados.ocorrencias) {
    const i = chaves.indexOf(chave(oc))
    if (i >= 0) {
      itens[i].faixas.push(faixaResumida(oc.faixa))
      continue
    }
    const ev = oc.eventualidade
    const situacao = situacaoDa(oc)
    chaves.push(chave(oc))
    itens.push({
      aulaId: oc.aulaId,
      disciplina: oc.disciplina,
      faixas: [faixaResumida(oc.faixa)],
      situacao,
      salas: salasDaOcorrencia(oc, situacao),
      foraDaSala: oc.foraDaSala,
      eventualidade: ev && { id: ev.id, tipo: ev.tipo, motivo: ev.motivo },
      remanejamento: ev?.tipo === "remanejamento" ? { data: ev.dataDestino!, faixas: ev.faixasDestino, sala: ev.salaDestino?.codigo ?? null } : null,
    })
  }
  for (const chegada of await chegadasNaData(db, data, { turmaIds: [turmaId] })) {
    itens.push({
      aulaId: null,
      disciplina: chegada.disciplina,
      faixas: chegada.faixas,
      situacao: "chega_remanejada",
      salas: [chegada.sala],
      foraDaSala: null,
      eventualidade: { id: chegada.eventualidadeId, tipo: "remanejamento", motivo: chegada.motivo },
      remanejamento: { data: chegada.de.data, faixas: chegada.de.faixas, sala: null },
    })
  }
  return { ...dados, itens }
}

/** As faixas em que a turma tem aula na data, fora as que não ocorrem ou foram para outra data. */
export function faixasOcupadas(itens: c.OcorrenciaDaTurma[]) {
  return itens.filter((i) => !["nao_ocorre", "turma_fora", "remanejada"].includes(i.situacao))
}

/** Onde a turma está em cada faixa da data (RF072). */
export const ondeEstaATurma = consulta({
  area: "disponibilidade_e_reservas",
  entrada: c.ondeEstaATurma,
  async executar(ctx, { turmaId, data }): Promise<c.OndeEstaATurma> {
    const turma = await lerTurma(ctx.db, turmaId)
    const [semestre] = await ctx.db.select().from(schema.semestre).where(eq(schema.semestre.id, turma.semestreId))
    if (data < semestre.inicio || data > semestre.fim) {
      throw new RegraRecusada(`A data ${emBr(data)} fica fora do semestre ${semestre.codigo} da ${turma.nome}.`)
    }
    const [turno] = await ctx.db.select({ id: schema.turno.id, nome: schema.turno.nome }).from(schema.turno).where(eq(schema.turno.id, turma.turnoId))
    const { diaSemAula, itens } = await ocorrenciasDaTurma(ctx.db, turmaId, data)
    const ordem = (i: c.OcorrenciaDaTurma) => (i.faixas[0] ? i.faixas[0].turnoId * 10 + i.faixas[0].ordem : 0)
    return {
      turma: { id: turma.id, nome: turma.nome, turno },
      data,
      diaSemAula,
      soConsulta: data < hoje(),
      ocorrencias: itens.sort((a, b) => ordem(a) - ordem(b)),
    }
  },
})
