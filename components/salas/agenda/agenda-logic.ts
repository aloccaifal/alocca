/**
 * O que a agenda tem além da grade.
 *
 * A grade mostra faixa por faixa. Esta lista diz, na ordem em que aconteceram,
 * o que de diferente existe naquele dia: o feriado, a sala em obra, a turma que
 * estará fora, a aula que não ocorre, a troca, o remanejamento e a reserva. É o
 * que a pessoa lê para saber se o dia está tranquilo antes de abrir a grade.
 */

import { salas, type Sala } from "../allocation/rooms-data"
import type { Tom } from "../status-chip"
import {
  diaSemAulaNa,
  isoDeDataBr,
  rotuloDataCurta,
  rotuloFaixas,
} from "../calendar/calendar-logic"
import {
  excecoesAtuais,
  remanejamentosAtuais,
  trocasAtuais,
} from "../calendar/eventuality-store"
import { reservas as reservasFixture } from "../calendar/occupancy-data"

export type EventualidadeDoDia = {
  id: string
  tipo: string
  texto: string
  tom: Tom
  /** O que a pessoa pode desfazer daqui, se puder. */
  desfazer?: { tipo: "excecao" | "troca" | "remanejamento"; id: string }
}

/** Salas que a agenda desenha: as ativas, no bloco pedido. */
export function salasDaAgenda({ bloco = "" }: { bloco?: string } = {}): Sala[] {
  return salas.filter((s) => s.situacao === "Ativa" && (!bloco || s.bloco === bloco))
}

function indisponivelNaData(sala: Sala, data: string): boolean {
  if (!sala.indisponivel) return false
  return (
    data >= isoDeDataBr(sala.indisponivel.de) &&
    data <= isoDeDataBr(sala.indisponivel.ate)
  )
}

export function eventualidadesDoDia(data: string): EventualidadeDoDia[] {
  const out: EventualidadeDoDia[] = []

  const semAula = diaSemAulaNa(data)
  if (semAula) {
    out.push({
      id: `dia-${data}`,
      tipo: "Dia sem aula",
      texto: semAula.motivo,
      tom: "info",
    })
  }

  for (const sala of salas) {
    if (sala.situacao !== "Ativa" || !indisponivelNaData(sala, data)) continue
    out.push({
      id: `indisp-${sala.codigo}`,
      tipo: "Sala indisponível",
      texto: `${sala.codigo} · ${sala.indisponivel?.motivo ?? ""}`,
      tom: "critico",
    })
  }

  for (const excecao of excecoesAtuais()) {
    if (excecao.data !== data) continue
    const quando = excecao.aTurnoTodo
      ? `${excecao.turno} inteira`
      : rotuloFaixas(excecao.turno, excecao.faixas)
    out.push({
      id: `exc-${excecao.id}`,
      tipo: excecao.tipo,
      texto: `${excecao.turma} · ${quando} · ${excecao.motivo}`,
      tom: "atencao",
      desfazer: { tipo: "excecao", id: excecao.id },
    })
  }

  for (const troca of trocasAtuais()) {
    if (troca.data !== data) continue
    out.push({
      id: `troca-${troca.id}`,
      tipo: "Troca de sala numa data",
      texto: `${troca.turma} · ${troca.disciplina} · ${troca.de} → ${troca.para} · ${rotuloFaixas(troca.turno, troca.faixas)}${troca.motivo ? ` · ${troca.motivo}` : ""}`,
      tom: troca.desfeita ? "neutro" : "info",
      desfazer: troca.desfeita ? undefined : { tipo: "troca", id: troca.id },
    })
  }

  for (const rem of remanejamentosAtuais()) {
    if (rem.data !== data && rem.dataDestino !== data) continue
    out.push({
      id: `rem-${rem.id}`,
      tipo: "Remanejamento de aula",
      texto: `${rem.turma} · ${rem.disciplina} · de ${rotuloDataCurta(rem.data)}, ${rem.faixa}ª para ${rotuloDataCurta(rem.dataDestino)}, ${rem.faixaDestino}ª (${rem.salaDestino})`,
      tom: rem.desfeita ? "neutro" : "info",
      desfazer: rem.desfeita ? undefined : { tipo: "remanejamento", id: rem.id },
    })
  }

  for (const reserva of reservasFixture) {
    if (reserva.data !== data || reserva.situacao !== "Ativa") continue
    out.push({
      id: `res-${reserva.id}`,
      tipo: "Reserva",
      texto: `${reserva.sala} · ${reserva.finalidade} · ${reserva.responsavel}`,
      tom: "ok",
    })
  }

  return out
}
