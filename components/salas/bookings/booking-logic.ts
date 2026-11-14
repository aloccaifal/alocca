/**
 * Regras da reserva de sala.
 *
 * Reservar é tomar faixas de um dia numa sala que tem dono. A conferência é o
 * que diz se dá: ela lê a mesma ocupação que a Agenda mostra, então a reserva
 * nunca promete uma faixa que a grade já mostrou tomada.
 */

import { salasPorCodigo } from "../allocation/rooms-data"
import type { Turma, Turno } from "../classes/classes-data"
import { PRIMEIRO_DIA_LETIVO, ULTIMO_DIA_LETIVO } from "../calendar/calendar-data"
import {
  diaLetivo,
  diaSemAulaNa,
  rotuloData,
  rotuloFaixas,
  somarDias,
} from "../calendar/calendar-logic"
import { ocupacaoDaSala } from "../calendar/occupancy-logic"
import type { Reserva } from "../calendar/occupancy-data"
import { reservasAtuais } from "./booking-store"

export const modosDatas = ["uma", "serie", "avulsas"] as const
export type ModoDatas = (typeof modosDatas)[number]

export const rotuloModoDatas: Record<ModoDatas, string> = {
  uma: "Uma data",
  serie: "Toda semana",
  avulsas: "Datas avulsas",
}

/** Toda semana, no mesmo dia da semana, até a data pedida (inclusive). */
export function datasDaSerie(desde: string, ate: string): string[] {
  /* Período ao contrário não é série de uma data: é pedido impossível. */
  if (ate < desde) return []
  const out: string[] = []
  for (let d = desde; d <= ate; d = somarDias(d, 7)) {
    out.push(d)
    if (out.length > 40) break
  }
  return out
}

/**
 * Data ISO (`aaaa-mm-dd`) ordena como texto porque é zero-padronada. O comparador
 * existe para dizer isso em código: `sort()` sozinho ordena qualquer coisa como
 * string, o que estaria errado para número.
 */
export const ordemIso = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

export function datasPedidas({
  modo,
  desde,
  ate,
  avulsas = [],
}: {
  modo: ModoDatas
  desde: string
  ate?: string
  avulsas?: string[]
}): string[] {
  if (modo === "serie") return datasDaSerie(desde, ate ?? desde)
  if (modo === "avulsas") return [...new Set([desde, ...avulsas])].sort(ordemIso)
  return [desde]
}

export type ConferenciaData = {
  data: string
  /** O que impede a reserva naquela data, faixa por faixa. */
  conflitos: string[]
  /** Motivo do dia sem aula, quando a data é um. */
  semAula: string | null
}

export type AvisoConferencia = {
  tom: "critico" | "atencao" | "info" | "ok"
  titulo: string
  detalhe?: string
}

export type ConferenciaReserva = {
  datas: ConferenciaData[];
  avisos: AvisoConferencia[]
  /** Datas em que a sala está de fato livre — são as que viram reserva. */
  livres: string[]
  podeSalvar: boolean
}

/**
 * Confere a reserva antes de escrever: fim de semana, sala indisponível, aula,
 * uso fixo e outra reserva no mesmo lugar. O que sobra é a sala livre — e é
 * disso que a tela fala com a pessoa.
 */
export function conferirReserva(
  {
    sala,
    turno,
    faixas,
    datas,
    participantes,
    ignorarId,
  }: {
    sala: string
    turno: Turno
    faixas: number[]
    datas: string[]
    participantes: number
    /** Ao alterar, a reserva conferida não briga consigo mesma. */
    ignorarId?: string
  },
  turmas: Turma[],
): ConferenciaReserva {
  const avisos: AvisoConferencia[] = []
  const conferidas: ConferenciaData[] = []

  const salaCad = salasPorCodigo.get(sala)
  if (!salaCad) {
    return {
      datas: [],
      avisos: [
        {
          tom: "critico",
          titulo: "Sala que não existe",
          detalhe: `${sala} não está no cadastro de salas. Escolha uma sala da lista.`,
        },
      ],
      livres: [],
      podeSalvar: false,
    }
  }
  if (salaCad.situacao !== "Ativa") {
    return {
      datas: [],
      avisos: [
        {
          tom: "critico",
          titulo: "Sala desativada",
          detalhe: `${sala} está ${salaCad.situacao.toLowerCase()} e não recebe reserva.`,
        },
      ],
      livres: [],
      podeSalvar: false,
    }
  }

  if (!datas.length) {
    return {
      datas: [],
      avisos: [
        {
          tom: "atencao",
          titulo: "Confira as datas",
          detalhe: "A data final vem antes da primeira data, ou nenhuma data foi pedida.",
        },
      ],
      livres: [],
      podeSalvar: false,
    }
  }

  if (!faixas.length) {
    return {
      datas: [],
      avisos: [
        {
          tom: "atencao",
          titulo: "Escolha ao menos uma faixa de horário.",
        },
      ],
      livres: [],
      podeSalvar: false,
    }
  }

  for (const data of datas) {
    const conflitos: string[] = []
    if (data < PRIMEIRO_DIA_LETIVO || data > ULTIMO_DIA_LETIVO) {
      conflitos.push(
        `fora do semestre letivo (${rotuloData(PRIMEIRO_DIA_LETIVO)} a ${rotuloData(ULTIMO_DIA_LETIVO)})`,
      )
    } else if (!diaLetivo(data)) {
      conflitos.push("fim de semana")
    } else {
      const grade = ocupacaoDaSala(sala, turno, data, turmas)
      for (const faixa of faixas) {
        const celula = grade[faixa - 1]
        if (!celula) {
          conflitos.push(`faixa ${faixa} não existe no turno ${turno}`)
          continue
        }
        if (celula.tipo === "aula") {
          conflitos.push(
            `${faixa}ª aula: aula da ${celula.turma} (${celula.detalhe ?? celula.texto})`,
          )
        } else if (celula.tipo === "fixo") {
          conflitos.push(`${faixa}ª aula: uso fixo (${celula.texto})`)
        } else if (celula.tipo === "reserva" && celula.reservaId !== ignorarId) {
          conflitos.push(
            `${faixa}ª aula: já reservada (${celula.texto} · ${celula.detalhe ?? "sem responsável"})`,
          )
        } else if (celula.tipo === "indisponivel") {
          conflitos.push(`sala indisponível (${celula.detalhe ?? celula.texto})`)
        }
      }
    }
    conferidas.push({ data, conflitos, semAula: diaSemAulaNa(data)?.motivo ?? null })
  }

  const livres = conferidas.filter((d) => d.conflitos.length === 0).map((d) => d.data)
  const ocupadas = conferidas.filter((d) => d.conflitos.length > 0)

  if (conferidas.length === 1 && ocupadas.length) {
    avisos.push({
      tom: "critico",
      titulo: "Sala com uso nessa data",
      detalhe: `${ocupadas[0].conflitos.join("; ")}. Escolha outra sala, data ou faixa de horário.`,
    })
  } else if (ocupadas.length) {
    avisos.push({
      tom: "atencao",
      titulo:
        ocupadas.length === 1
          ? "Uma data tem uso nesta sala"
          : `${ocupadas.length} datas têm uso nesta sala`,
      detalhe: ocupadas
        .map((d) => `${rotuloData(d.data)}: ${d.conflitos.join("; ")}`)
        .join(" · "),
    })
  }

  if (salaCad.cadeiras != null && participantes > salaCad.cadeiras) {    avisos.push({
      tom: "atencao",
      titulo: "Mais participantes que cadeiras",
      detalhe: `${participantes} participantes para ${salaCad.cadeiras} cadeiras.`,
    })
  }

  const semAula = conferidas.filter((d) => d.semAula)
  if (semAula.length) {
    avisos.push({
      tom: "info",
      titulo: semAula.length === 1 ? "Dia sem aula" : "Dias sem aula",
      detalhe: semAula
        .map((d) => `${rotuloData(d.data)} — ${d.semAula}`)
        .join(", ") + ": as aulas regulares não acontecem.",
    })
  }

  if (livres.length) {
    avisos.unshift(
      datas.length > 1
        ? {
            tom: "ok",
            titulo:
              livres.length === datas.length
                ? `${livres.length} datas livres`
                : `${livres.length} de ${datas.length} datas livres`,
          }
        : {
            tom: "ok",
            titulo: "Sala livre",
            detalhe: `${sala} livre ${rotuloFaixas(turno, faixas)} de ${rotuloData(datas[0])}.`,
          },
    )
  }

  const bloqueada =
    conferidas.length === 1 ? ocupadas.length > 0 : livres.length === 0

  return {
    datas: conferidas,
    avisos,
    livres,
    podeSalvar: !bloqueada,
  }
}

export type FiltroReserva = {
  termo: string
  de: string
  ate: string
  turno: string
  finalidade: string
  situacao: string
}

export const filtroReservaPadrao: FiltroReserva = {
  termo: "",
  de: "",
  ate: "",
  turno: "",
  finalidade: "",
  situacao: "Ativa",
}

/** A lista da tela: busca, período, turno, finalidade e situação. */
export function reservasFiltradas(
  filtro: FiltroReserva,
  reservas = reservasAtuais(),
): Reserva[] {
  const termo = filtro.termo.trim().toLowerCase()
  return reservas
    .filter(
      (r) =>
        (!termo ||
          r.sala.toLowerCase().includes(termo) ||
          r.responsavel.toLowerCase().includes(termo)) &&
        (!filtro.de || r.data >= filtro.de) &&
        (!filtro.ate || r.data <= filtro.ate) &&
        (!filtro.turno || r.turno === filtro.turno) &&
        (!filtro.finalidade || r.finalidade === filtro.finalidade) &&
        (filtro.situacao === "Todas" || r.situacao === filtro.situacao),
    )
    .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0))
}
