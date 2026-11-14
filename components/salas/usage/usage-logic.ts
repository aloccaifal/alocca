/**
 * Uso e aproveitamento das salas.
 *
 * As duas taxas que a tela mostra saem da mesma grade que a Agenda mostra: a
 * semana típica da sala, de segunda a sexta, em cada turno. Taxa de uso é
 * quantas faixas a sala tem ocupada; aproveitamento é quantas das cadeiras dela
 * estão de facto usadas por alunos de turma.
 */

import { salas, type Sala } from "../allocation/rooms-data"
import { ordemTurno, type Turma } from "../classes/classes-data"
import { quantidadeDaDisciplina, quantidadeDaTurma } from "../classes/detail-logic"
import { ocupacaoDaSala } from "../calendar/occupancy-logic"
import { DATA_HOJE } from "../calendar/calendar-data"
import { nomeDoDia, segundaDaSemana, somarDias } from "../calendar/calendar-logic"

/** Abaixo disso, a turma tem sobra de cadeiras: a sala é grande demais. */
export const LIMITE_SOBRA = 0.5

export type IndicadoresSala = {
  /** Faixas ocupadas sobre faixas da semana. */
  uso: number
  comUso: number
  total: number
  /** Cadeiras usadas por alunos sobre cadeiras existentes; null sem turma na sala. */
  aproveitamento: number | null
}

const DIAS = [0, 1, 2, 3, 4]

/** A semana típica da sala: as faixas de segunda a sexta, nos três turnos. */
export function indicadoresDaSala(
  sala: Sala,
  semanaDe: string,
  turmas: Turma[],
): IndicadoresSala {
  const segunda = segundaDaSemana(semanaDe)
  let total = 0
  let comUso = 0
  let cadeirasUsadas = 0
  let cadeirasTotais = 0

  for (const turno of ordemTurno) {
    for (const deslocado of DIAS) {
      const dia = somarDias(segunda, deslocado)
      for (const celula of ocupacaoDaSala(sala.codigo, turno, dia, turmas)) {
        total += 1
        /* Uso é faixa com gente na sala: aula, uso fixo ou reserva. */
        if (celula.tipo !== "aula" && celula.tipo !== "fixo" && celula.tipo !== "reserva")
          continue
        comUso += 1
        if (celula.tipo === "aula" && sala.cadeiras && celula.turma) {
          const turma = turmas.find((t) => t.codigo === celula.turma)
          /*
           * Quem senta aqui são os alunos da disciplina daquela faixa, não a
           * maior turma do horário: uma sala de 40 com uma aula de 24 senta 24.
           */
          const alunos = turma
            ? celula.disciplina
              ? quantidadeDaDisciplina(turma, celula.disciplina)
              : quantidadeDaTurma(turma)
            : null
          if (alunos != null) {
            cadeirasUsadas += Math.min(alunos, sala.cadeiras)
            cadeirasTotais += sala.cadeiras
          }
        }
      }
    }
  }

  return {
    uso: total ? comUso / total : 0,
    comUso,
    total,
    aproveitamento: cadeirasTotais ? cadeirasUsadas / cadeirasTotais : null,
  }
}

function cadeirasDa(turma: Turma): number | null {
  if (!turma.sala) return null
  return salas.find((s) => s.codigo === turma.sala)?.cadeiras ?? null
}

/** Turma em sala menor que a quantidade de alunos considerada. */
export function turmasAcimaDaCapacidade(turmas: Turma[]): Turma[] {
  return turmas.filter((t) => {
    const cadeiras = cadeirasDa(t)
    const alunos = quantidadeDaTurma(t)
    return cadeiras != null && alunos != null && alunos > cadeiras
  })
}

/** Turma em sala onde sobram mais cadeiras do que o limite aceita. */
export function turmasComSobra(
  turmas: Turma[],
  limite = LIMITE_SOBRA,
): Turma[] {
  return turmas.filter((t) => {
    const cadeiras = cadeirasDa(t)
    const alunos = quantidadeDaTurma(t)
    return cadeiras != null && alunos != null && alunos < limite * cadeiras
  })
}

/** A sala em que a turma está, para dizer quantas cadeiras ela tem. */
export function cadeirasDaTurma(turma: Turma): number | null {
  return cadeirasDa(turma)
}

/** Média das taxas de uso das salas do recorte — o número do cartão do topo. */
export function usoMedio(
  tipo: string,
  bloco: string,
  semanaDe: string,
  turmas: Turma[],
): { uso: number; salas: number } {
  const recorte = salas.filter(
    (s) => s.situacao === "Ativa" && s.tipo === tipo && (!bloco || s.bloco === bloco),
  )
  if (!recorte.length) return { uso: 0, salas: 0 }
  const somas = recorte.map((s) => indicadoresDaSala(s, semanaDe, turmas))
  return {
    uso: somas.reduce((acum, i) => acum + i.uso, 0) / somas.length,
    salas: recorte.length,
  }
}

/** Média do aproveitamento entre as salas que têm turma. */
export function aproveitamentoMedio(
  tipo: string,
  bloco: string,
  semanaDe: string,
  turmas: Turma[],
): number | null {
  const valores = salas
    .filter((s) => s.situacao === "Ativa" && s.tipo === tipo && (!bloco || s.bloco === bloco))
    .map((s) => indicadoresDaSala(s, semanaDe, turmas).aproveitamento)
    .filter((v): v is number => v != null)
  if (!valores.length) return null
  return valores.reduce((acum, v) => acum + v, 0) / valores.length
}

/** A semana que a tela usa como referência. */
export const SEMANA_DE_REFERENCIA = DATA_HOJE

/** "sexta-feira" — o rodapé diz de qual semana são os números. */
export function rotuloSemana(data: string): string {
  return `${nomeDoDia(somarDias(segundaDaSemana(data), 4))} da semana de ${data}`
}
