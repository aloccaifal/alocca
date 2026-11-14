/**
 * O que ocupa uma sala numa data.
 *
 * É uma pergunta só — sala, turno, dia, faixa — e é ela que as cinco telas de
 * Salas respondem. A resposta vem de uma única função para que a Agenda, a sala
 * livre, a reserva, o mapa e o uso não possam discordar entre si: uso fixo,
 * grade da turma que tem a sala, encaixe dado em Encaixes, exceção da data,
 * troca ou remanejamento registrado na agenda, reserva e indisponibilidade.
 */

import type { Sala } from "../allocation/rooms-data"
import { horariosPorTurno } from "../classes/detail-data"
import { gradeDaTurma } from "../classes/detail-logic"
import type { Turma, Turno } from "../classes/classes-data"
import { aulasParaEncaixe } from "../fits/fits-logic"
import { salasDadasAtuais } from "../fits/fits-store"
import { salaAtual, salasAtuais } from "../registry/registry-store"
import { destinacaoDaSala, usoFixoDaSala } from "../uses/uses-store"
import {
  diaLetivo,
  diaSemAulaNa,
  isoDeDataBr,
  nomeDoDia,
  rotuloDataCurta,
} from "./calendar-logic"
import {
  excecoesAtuais,
  remanejamentosAtuais,
  trocasAtuais,
} from "./eventuality-store"
import type { Reserva } from "./occupancy-data"
import { reservasAtuais } from "../bookings/booking-store"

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
  /** Disciplina da aula nesta faixa; é o que diz quantos alunos sentam aqui. */
  disciplina: string | null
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
    disciplina: null,
    reservaId: null,
    eventualidadeId: null,
  }
}

function reservasAtivasEm(codigo: string, data: string): Reserva[] {
  return reservasAtuais().filter(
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
  const sala = salaAtual(codigo)
  const janela = sala?.indisponivel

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
        c.disciplina = null
        c.reservaId = reserva.id
        c.eventualidadeId = null
      }
    }
  }

  /*
   * Sala em obra não se oferece em dia nenhum — nem no fim de semana nem no
   * feriado, em que a faixa estaria livre. Por isso ela vale também antes dos
   * dois retornos antecipados abaixo.
   */
  const aplicarIndisponibilidade = () => {
    if (!janela || data < isoDeDataBr(janela.de) || data > isoDeDataBr(janela.ate)) return
    for (const c of celulas) {
      c.tipo = "indisponivel"
      c.texto = "Sala indisponível"
      c.detalhe = janela.motivo
      c.turma = null
      c.disciplina = null
      c.reservaId = null
      c.eventualidadeId = null
    }
  }

  if (!diaLetivo(data) || !dia) {
    for (const c of celulas) {
      c.tipo = "sem-aula"
      c.texto = "Sem aula neste dia"
    }
    aplicarIndisponibilidade()
    aplicarReservas()
    return celulas
  }

  if (semAula) {
    for (const c of celulas) {
      c.tipo = "sem-aula"
      c.texto = semAula.motivo
    }
    aplicarIndisponibilidade()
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
        c.disciplina = aula.disciplina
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
          c.disciplina = aula.disciplina
        } else if (aula.tipo === "fora") {
          c.tipo = "fora"
          c.texto = aula.disciplina
          c.detalhe = "Turma fora da sala"
          c.turma = turma.codigo
          c.disciplina = aula.disciplina
        }
      }
    }
  }

  // ─── encaixes dados nesta sessão e no semestre ────────────────────────────
  for (const aula of aulasParaEncaixe(turmas, salasDadasAtuais())) {
    if (aula.sala !== codigo || aula.turno !== turno || aula.dia !== dia) continue
    for (const periodo of aula.faixas) {
      const c = celulas[periodo - 1]
      if (!c) continue
      c.tipo = "aula"
      c.texto = aula.turma ?? aula.nome ?? aula.disciplina
      c.detalhe = `${aula.disciplina} · encaixe`
      c.turma = aula.turma
      c.disciplina = aula.disciplina
    }
  }

  // ─── exceção da data: a aula não ocorre, ou a turma estará fora ───────────
  for (const turma of turmas) {
    for (const excecao of excecoesAtuais()) {
      if (
        excecao.turma !== turma.codigo ||
        excecao.data !== data ||
        excecao.turno !== turno
      )
        continue
      const faixas = excecao.aTurnoTodo
        ? celulas.map((c) => c.periodo)
        : excecao.faixas
      for (const periodo of faixas) {
        const c = celulas[periodo - 1]
        /*
         * A exceção é de uma turma só. Ela só desmente a faixa em que aquela
         * turma aula: o uso fixo, o encaixe de outra aula e a faixa de outra
         * turma continuam como estavam.
         */
        if (!c || c.turma !== turma.codigo) continue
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
      } else if (troca.para === codigo && aceitaAulaNaFaixa(c)) {
        c.tipo = "aula"
        c.texto = troca.turma
        c.detalhe = `${troca.disciplina} · troca nesta data`
        c.turma = troca.turma
        c.disciplina = troca.disciplina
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
      if (c && aceitaAulaNaFaixa(c)) {
        c.tipo = "aula"
        c.texto = rem.turma
        c.detalhe = `${rem.disciplina} · remanejada`
        c.turma = rem.turma
        c.disciplina = rem.disciplina
        c.eventualidadeId = rem.id
      }
    }
  }

  // ─── sala indisponível na data: vale sobre o que estivesse na faixa ───────
  aplicarIndisponibilidade()

  aplicarReservas()
  return celulas
}

/**
 * Faixa que recebe uma aula trazida de outra data ou de outra sala: a sala tem
 * de estar fisicamente vazia. Livre, aula vaga e "a turma da sala está fora"
 * são vazias; o resto já tem dono.
 */
function aceitaAulaNaFaixa(c: CelulaOcupacao): boolean {
  return c.tipo === "livre" || c.tipo === "vaga" || c.tipo === "fora"
}

/**
 * Faixa que aceita reserva: a sala tem de estar vazia, e é o tipo da célula que
 * diz isso — não de onde ela veio. A faixa em que a turma está fora, a que a
 * aula não vai ocorrer e a do dia sem aula estão todas vazias; a faixa que a
 * troca ou o remanejamento trouxe uma aula (`aula`) está tomada.
 */
export function reservavelNaCelula(c: CelulaOcupacao): boolean {
  return (
    c.tipo === "livre" ||
    c.tipo === "vaga" ||
    c.tipo === "fora" ||
    c.tipo === "excecao" ||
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

  for (const sala of salasAtuais()) {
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

/** Toda reserva ativa de uma sala, para a agenda e para a tela de Reservas. */
export function reservasDaSala(codigo: string): Reserva[] {
  return reservasAtuais().filter((r) => r.sala === codigo)
}
