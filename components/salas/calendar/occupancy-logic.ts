/**
 * O que ocupa uma sala numa data.
 *
 * É uma pergunta só — sala, turno, dia, faixa — e é ela que as cinco telas de
 * Salas respondem. A resposta vem de uma única função para que a Agenda, a sala
 * livre, a reserva, o mapa e o uso não possam discordar entre si: uso fixo,
 * grade da turma que tem a sala, encaixe dado em Encaixes, exceção da data,
 * troca ou remanejamento registrado na agenda, reserva e indisponibilidade.
 */

import { salas, salasPorCodigo, type Sala } from "../allocation/rooms-data"
import { horariosPorTurno } from "../classes/detail-data"
import { gradeDaTurma } from "../classes/detail-logic"
import type { Turma, Turno } from "../classes/classes-data"
import { aulasParaEncaixe } from "../fits/fits-logic"
import { salasDadasAtuais } from "../fits/fits-store"
import { destinacaoDaSala, usoFixoDaSala } from "../uses/uses-store"
import {
  diaLetivo,
  diaSemAulaNa,
  isoDeDataBr,
  nomeDoDia,
  rotuloDataCurta,
} from "./calendar-logic"
import {
  excecaoDesfeita,
  remanejamentosAtuais,
  trocasAtuais,
} from "./eventuality-store"
import { excecoes, reservas as reservasFixture, type Reserva } from "./occupancy-data"

export const tiposCelula = [
  "livre",
  "aula",
  "vaga",
  "fora",
  "fixo",
  "reserva",
  "excecao",
  "indisponivel",
  "sem-aula",
] as const
export type TipoCelula = (typeof tiposCelula)[number]

export type CelulaOcupacao = {
  /** Faixa do turno, 1-based. */
  periodo: number
  tipo: TipoCelula
  /** O que se lê na célula. */
  texto: string
  /** A linha miúda embaixo: disciplina, responsável, motivo. */
  detalhe: string | null
  /** Código da turma da aula; null quando a célula não é de turma. */
  turma: string | null
  reservaId: string | null
  /** Exceção, troca ou remanejamento que explica a célula. */
  eventualidadeId: string | null
}

function celula(periodo: number): CelulaOcupacao {
  return {
    periodo,
    tipo: "livre",
    texto: "Livre",
    detalhe: null,
    turma: null,
    reservaId: null,
    eventualidadeId: null,
  }
}

function reservasAtivasEm(codigo: string, data: string): Reserva[] {
  return reservasFixture.filter(
    (r) => r.situacao === "Ativa" && r.sala === codigo && r.data === data,
  )
}

/**
 * Grade de uma sala num dia. Cada faixa recebe uma célula; a ordem das regras é
 * a ordem em que o sistema decide: primeiro o que vale o turno inteiro (uso
 * fixo), depois as aulas, depois o que a data tem de diferente, por último a
 * reserva — que toma a faixa mesmo em cima de aula.
 */
export function ocupacaoDaSala(
  codigo: string,
  turno: Turno,
  data: string,
  turmas: Turma[],
): CelulaOcupacao[] {
  const celulas = horariosPorTurno[turno].map((a) => celula(a.periodo))
  const dia = nomeDoDia(data)
  const semAula = diaSemAulaNa(data)

  const aplicarReservas = () => {
    for (const reserva of reservasAtivasEm(codigo, data)) {
      if (reserva.turno !== turno) continue
      for (const periodo of reserva.faixas) {
        const c = celulas[periodo - 1]
        if (!c) continue
        c.tipo = "reserva"
        c.texto = reserva.finalidade
        c.detalhe = reserva.responsavel
        c.turma = null
        c.reservaId = reserva.id
        c.eventualidadeId = null
      }
    }
  }

  if (!diaLetivo(data) || !dia) {
    for (const c of celulas) {
      c.tipo = "sem-aula"
      c.texto = "Sem aula neste dia"
    }
    aplicarReservas()
    return celulas
  }

  if (semAula) {
    for (const c of celulas) {
      c.tipo = "sem-aula"
      c.texto = semAula.motivo
    }
    aplicarReservas()
    return celulas
  }

  const uso = usoFixoDaSala(codigo, turno)
  if (uso) {
    for (const c of celulas) {
      c.tipo = "fixo"
      c.texto = uso.atividade
      c.detalhe = "Uso fixo no turno"
    }
  }

  // ─── aulas das turmas do turno ───────────────────────────────────────────
  for (const turma of turmas) {
    if (turma.turno !== turno) continue
    for (const aula of gradeDaTurma(turma)) {
      if (aula.dia !== dia) continue
      const c = celulas[aula.periodo - 1]
      if (!c) continue
      const naSalaDaTurma = turma.sala === codigo
      if (aula.sala === codigo) {
        c.tipo = "aula"
        c.texto = turma.codigo
        c.detalhe = aula.disciplina
        c.turma = turma.codigo
      } else if (naSalaDaTurma && c.tipo !== "aula") {
        // A faixa é da turma mas a aula acontece em outro lugar: a sala fica
        // livre, e é isso que a célula diz.
        if (aula.tipo === "vaga") {
          c.tipo = "vaga"
          c.texto = "Aula vaga"
        } else if (aula.tipo === "laboratorio") {
          c.tipo = "fora"
          c.texto = "Turma em laboratório"
          c.detalhe = aula.disciplina
          c.turma = turma.codigo
        } else if (aula.tipo === "fora") {
          c.tipo = "fora"
          c.texto = aula.disciplina
          c.detalhe = "Turma fora da sala"
          c.turma = turma.codigo
        }
      }
    }
  }

  // ─── encaixes dados nesta sessão e no semestre ────────────────────────────
  for (const aula of aulasParaEncaixe(turmas, salasDadasAtuais())) {
    if (aula.sala !== codigo || aula.turno !== turno) continue
    for (const periodo of aula.faixas) {
      const c = celulas[periodo - 1]
      if (!c) continue
      c.tipo = "aula"
      c.texto = aula.turma ?? aula.nome ?? aula.disciplina
      c.detalhe = `${aula.disciplina} · encaixe`
      c.turma = aula.turma
    }
  }

  // ─── exceção da data: a aula não ocorre, ou a turma estará fora ───────────
  for (const turma of turmas) {
    for (const excecao of excecoes) {
      if (
        excecao.turma !== turma.codigo ||
        excecao.data !== data ||
        excecao.turno !== turno ||
        excecaoDesfeita(excecao.id)
      )
        continue
      const faixas = excecao.aTurnoTodo
        ? celulas.map((c) => c.periodo)
        : excecao.faixas
      for (const periodo of faixas) {
        const c = celulas[periodo - 1]
        if (!c) continue
        c.tipo = "excecao"
        c.texto = excecao.motivo
        c.detalhe = `${turma.codigo} · ${excecao.tipo}`
        c.turma = turma.codigo
        c.eventualidadeId = excecao.id
      }
    }
  }

  // ─── troca de sala e remanejamento registrados na agenda ──────────────────
  for (const troca of trocasAtuais()) {
    if (troca.desfeita || troca.data !== data || troca.turno !== turno) continue
    for (const periodo of troca.faixas) {
      const c = celulas[periodo - 1]
      if (!c) continue
      if (troca.de === codigo && c.turma === troca.turma) {
        c.tipo = "fora"
        c.texto = `Aula na ${troca.para}`
        c.detalhe = `${troca.turma} · troca nesta data`
        c.eventualidadeId = troca.id
      } else if (troca.para === codigo && (c.tipo === "livre" || c.tipo === "vaga")) {
        c.tipo = "aula"
        c.texto = troca.turma
        c.detalhe = `${troca.disciplina} · troca nesta data`
        c.turma = troca.turma
        c.eventualidadeId = troca.id
      }
    }
  }

  for (const rem of remanejamentosAtuais()) {
    if (rem.desfeita) continue
    if (rem.sala === codigo && rem.data === data && rem.turno === turno) {
      const c = celulas[rem.faixa - 1]
      if (c && c.turma === rem.turma) {
        c.tipo = "fora"
        c.texto = "Aula remanejada"
        c.detalhe = `para ${rotuloDataCurta(rem.dataDestino)}, ${rem.faixaDestino}ª aula`
        c.eventualidadeId = rem.id
      }
    }
    if (
      rem.salaDestino === codigo &&
      rem.dataDestino === data &&
      rem.turnoDestino === turno
    ) {
      const c = celulas[rem.faixaDestino - 1]
      if (c && (c.tipo === "livre" || c.tipo === "vaga")) {
        c.tipo = "aula"
        c.texto = rem.turma
        c.detalhe = `${rem.disciplina} · remanejada`
        c.turma = rem.turma
        c.eventualidadeId = rem.id
      }
    }
  }

  // ─── sala indisponível na data: vale sobre o que estivesse na faixa ───────
  const sala = salasPorCodigo.get(codigo)
  const janela = sala?.indisponivel
  if (janela && data >= isoDeDataBr(janela.de) && data <= isoDeDataBr(janela.ate)) {
    for (const c of celulas) {
      c.tipo = "indisponivel"
      c.texto = "Sala indisponível"
      c.detalhe = janela.motivo
      c.turma = null
      c.eventualidadeId = null
    }
  }

  aplicarReservas()
  return celulas
}

/**
 * Faixa que aceita reserva: livre, vaga, ou do turno sem aula. A faixa em que a
 * turma está fora também — a sala está vazia, e é para isso que ela serve.
 */
export function reservavelNaCelula(c: CelulaOcupacao): boolean {
  if (c.eventualidadeId) return false
  return (
    c.tipo === "livre" ||
    c.tipo === "vaga" ||
    c.tipo === "fora" ||
    c.tipo === "sem-aula"
  )
}

export type FiltroSalaLivre = {
  cadeiras: number | null
  bloco: string
  tipo: string
  itens: string[]
}

export const filtroSalaLivrePadrao: FiltroSalaLivre = {
  cadeiras: null,
  bloco: "",
  tipo: "",
  itens: [],
}

export type SalaLivre = {
  sala: Sala
  /** O que cada faixa pedida tem — é o que a tela mostra na linha. */
  celulas: CelulaOcupacao[]
  /** Por que a sala entrou, em critérios legíveis. */
  criterios: string[]
}

/**
 * Por que uma sala não entra na lista de livres. Vazio = ela entra.
 * A ordem é a do protótipo: situação, tipo, bloco, capacidade, itens, ocupação.
 */
function motivoExclusao(
  sala: Sala,
  filtro: FiltroSalaLivre,
  celulas: CelulaOcupacao[],
): string | null {
  if (sala.situacao !== "Ativa") return "sala desativada"
  if (filtro.tipo && sala.tipo !== filtro.tipo) return `não é ${filtro.tipo.toLowerCase()}`
  if (filtro.bloco && sala.bloco !== filtro.bloco) return "fora do bloco"
  if (filtro.cadeiras && sala.cadeiras !== null && sala.cadeiras < filtro.cadeiras)
    return `só ${sala.cadeiras} cadeiras`
  const quebrado = filtro.itens.find((item) => sala.itens[item] === false)
  if (quebrado) return `${quebrado} com defeito`
  const tomada = celulas.find((c) => !reservavelNaCelula(c))
  if (tomada)
    return `${tomada.periodo}ª aula: ${tomada.texto.toLowerCase()}`
  return null
}

/**
 * Salas livres em todas as faixas pedidas, com o motivo de quem ficou de fora —
 * a tela mostra os dois grupos, porque "não entrou" sem explicação não decide
 * nada.
 */
export function salasLivresEm(
  {
    data,
    turno,
    faixas,
    turmas,
    filtro = filtroSalaLivrePadrao,
  }: {
    data: string
    turno: Turno
    /** Faixas 1-based pedidas. */
    faixas: number[]
    turmas: Turma[]
    filtro?: FiltroSalaLivre
  },
): { livres: SalaLivre[]; fora: { sala: Sala; motivo: string }[] } {
  const livres: SalaLivre[] = []
  const fora: { sala: Sala; motivo: string }[] = []

  for (const sala of salas) {
    const celulas = ocupacaoDaSala(sala.codigo, turno, data, turmas).filter((c) =>
      faixas.includes(c.periodo),
    )
    const motivo = motivoExclusao(sala, filtro, celulas)
    if (motivo) {
      fora.push({ sala, motivo })
      continue
    }
    const criterios: string[] = []
    if (sala.cadeiras === null) criterios.push("capacidade desconhecida")
    else if (filtro.cadeiras) criterios.push(`${sala.cadeiras} cadeiras`)
    const destinacao = destinacaoDaSala(sala.codigo, turno)
    if (destinacao) criterios.push(`destinada a ${destinacao.curso}`)
    if (sala.indisponivel) criterios.push("com janela de indisponibilidade no semestre")
    livres.push({ sala, celulas, criterios })
  }

  return { livres, fora }
}

/** Toda reserva ativa de uma sala, para a tela de Reservas e para a agenda. */
export function reservasDaSala(codigo: string): Reserva[] {
  return reservasFixture.filter((r) => r.sala === codigo)
}
