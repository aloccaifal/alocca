/**
 * Regras do mapa de salas.
 *
 * O mapa é a alocação do semestre vista por sala: quem ocupa a sala em cada
 * turno, o curso a que ela foi destinada e o que precisa de atenção. É a única
 * tela que mostra o semestre inteiro de uma vez — por isso ela lê as mesmas
 * lojas que as telas de turma, de uso fixo e de encaixe, em vez de um resumo.
 */

import { salas, type Sala } from "../allocation/rooms-data"
import { ordemTurno, type Turma, type Turno } from "../classes/classes-data"
import { quantidadeDaTurma } from "../classes/detail-logic"
import { destinacaoDaSala, usoFixoDaSala } from "../uses/uses-store"

export type CelulaMapa = {
  /** Turma que tem a sala como referência naquele turno. */
  turma: Turma | null
  /** Atividade de uso fixo do turno. */
  usoFixo: string | null
  /** Curso a que a sala foi destinada no turno. */
  destinacao: string | null
  /** O curso que a célula representa: o da turma, ou o da destinação. */
  curso: string | null
}

export type LinhaMapa = {
  sala: Sala
  celulas: Record<Turno, CelulaMapa>
}

function celulaDaSala(sala: Sala, turno: Turno, turmas: Turma[]): CelulaMapa {
  const turma = turmas.find((t) => t.sala === sala.codigo && t.turno === turno) ?? null
  const uso = usoFixoDaSala(sala.codigo, turno)
  const destinacao = destinacaoDaSala(sala.codigo, turno)
  return {
    turma,
    usoFixo: uso?.atividade ?? null,
    destinacao: destinacao?.curso ?? null,
    curso: turma?.curso ?? destinacao?.curso ?? null,
  }
}

/** As salas do mapa: ativas, no bloco pedido, com o curso filtrado se pedido. */
export function linhasDoMapa({
  bloco = "",
  curso = "",
  turmas,
}: {
  bloco?: string
  curso?: string
  turmas: Turma[]
}): LinhaMapa[] {
  return salas
    .filter((s) => s.situacao === "Ativa" && (!bloco || s.bloco === bloco))
    .map((sala) => ({
      sala,
      celulas: Object.fromEntries(
        ordemTurno.map((turno) => [turno, celulaDaSala(sala, turno, turmas)]),
      ) as Record<Turno, CelulaMapa>,
    }))
    .filter(
      (linha) =>
        !curso ||
        ordemTurno.some((turno) => linha.celulas[turno].curso === curso),
    )
}

/** O que se lê na célula: a turma, o uso, o curso destinado, ou nada. */
export function textoCelulaMapa(celula: CelulaMapa, sala: Sala): string {
  if (celula.turma) return celula.turma.codigo
  if (celula.usoFixo) return celula.usoFixo
  if (celula.destinacao) return celula.destinacao
  if (sala.tipo === "Laboratório") return "laboratório"
  return "livre"
}

/** O aviso miúdo da coluna Observação, no mapa de um turno só. */
export function observacaoDaCelula(
  celula: CelulaMapa,
  sala: Sala,
): string {
  const alunos = celula.turma ? quantidadeDaTurma(celula.turma) : null
  if (celula.usoFixo) return "Uso fixo"
  if (sala.tipo === "Laboratório") return "Laboratório (horário oficial)"
  if (celula.destinacao && !celula.turma) return "Destinada ao curso"
  if (celula.turma && sala.cadeiras != null && alunos != null && alunos > sala.cadeiras)
    return "Acima da capacidade"
  return ""
}

/** Turmas sem sala de referência — é o que impede o mapa de fechar. */
export function turmasSemSala(
  { turno = "", curso = "" }: { turno?: string; curso?: string },
  turmas: Turma[],
): Turma[] {
  return turmas.filter(
    (t) =>
      !t.sala &&
      (!turno || t.turno === turno) &&
      (!curso || t.curso === curso),
  )
}
