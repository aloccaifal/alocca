import type { Sala } from "../allocation/rooms-data"
import type { Turma } from "../classes/classes-data"
import type { Tom } from "../shared/status-chip"
import {
  diaSemAulaNa,
  rotuloDataCurta,
  rotuloFaixas,
} from "../calendar/calendar-logic"
import { DATA_HOJE } from "../calendar/calendar-data"
import {
  excecoesAtuais,
  remanejamentosAtuais,
  trocasAtuais,
} from "../calendar/eventuality-store"
import { reservasAtuais } from "../bookings/booking-store"
import { salasAtuais } from "../registry/registry-store"

export type EventualidadeDoDia = {
  id: string
  tipo: string
  texto: string
  tom: Tom

  salas: string[]

  desfazer?: { tipo: "excecao" | "troca" | "remanejamento"; id: string }
}

function podeDesfazer(...datas: string[]): boolean {
  return datas.every((d) => d >= DATA_HOJE)
}

function salaDaTurma(turma: string, turmas: Turma[]): string[] {
  const sala = turmas.find((t) => t.codigo === turma)?.sala
  return sala ? [sala] : []
}

export function salasDaAgenda({ bloco = "" }: { bloco?: string } = {}): Sala[] {
  return salasAtuais().filter((s) => s.situacao === "Ativa" && (!bloco || s.bloco === bloco))
}

function indisponivelNaData(sala: Sala, data: string): boolean {
  if (!sala.indisponivel) return false
  return (
    data >= sala.indisponivel.de &&
    data <= sala.indisponivel.ate
  )
}

export function eventualidadesDoDia(
  data: string,
  turmas: Turma[] = [],
): EventualidadeDoDia[] {
  const out: EventualidadeDoDia[] = []

  const semAula = diaSemAulaNa(data)
  if (semAula) {
    out.push({
      id: `dia-${data}`,
      tipo: "Dia sem aula",
      texto: semAula.motivo,
      tom: "info",
      salas: [],
    })
  }

  for (const sala of salasAtuais()) {
    if (sala.situacao !== "Ativa" || !indisponivelNaData(sala, data)) continue
    out.push({
      id: `indisp-${sala.codigo}`,
      tipo: "Sala indisponível",
      texto: `${sala.codigo} · ${sala.indisponivel?.motivo ?? ""}`,
      tom: "critico",
      salas: [sala.codigo],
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
      salas: salaDaTurma(excecao.turma, turmas),
      desfazer: podeDesfazer(excecao.data)
        ? { tipo: "excecao", id: excecao.id }
        : undefined,
    })
  }

  for (const troca of trocasAtuais()) {
    if (troca.data !== data) continue
    out.push({
      id: `troca-${troca.id}`,
      tipo: "Troca de sala numa data",
      texto: `${troca.turma} · ${troca.disciplina} · ${troca.de} → ${troca.para} · ${rotuloFaixas(troca.turno, troca.faixas)}${troca.motivo ? ` · ${troca.motivo}` : ""}`,
      tom: troca.desfeita ? "neutro" : "info",
      salas: [troca.de, troca.para],
      desfazer:
        troca.desfeita || !podeDesfazer(troca.data)
          ? undefined
          : { tipo: "troca", id: troca.id },
    })
  }

  for (const rem of remanejamentosAtuais()) {
    if (rem.data !== data && rem.dataDestino !== data) continue
    out.push({
      id: `rem-${rem.id}`,
      tipo: "Remanejamento de aula",
      texto: `${rem.turma} · ${rem.disciplina} · de ${rotuloDataCurta(rem.data)}, ${rem.faixa}ª para ${rotuloDataCurta(rem.dataDestino)}, ${rem.faixaDestino}ª (${rem.salaDestino})`,
      tom: rem.desfeita ? "neutro" : "info",

      salas: [rem.sala, rem.salaDestino],
      desfazer:
        rem.desfeita || !podeDesfazer(rem.data, rem.dataDestino)
          ? undefined
          : { tipo: "remanejamento", id: rem.id },
    })
  }

  for (const reserva of reservasAtuais()) {
    if (reserva.data !== data || reserva.situacao !== "Ativa") continue
    out.push({
      id: `res-${reserva.id}`,
      tipo: "Reserva",
      texto: `${reserva.sala} · ${reserva.finalidade} · ${reserva.responsavel}`,
      tom: "ok",
      salas: [reserva.sala],
    })
  }

  return out
}
