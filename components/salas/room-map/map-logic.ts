import type { Sala } from "../allocation/rooms-data"
import { ordemTurno, type Turma, type Turno } from "../classes/classes-data"
import { quantidadeDaTurma } from "../classes/detail-logic"
import { salasAtuais } from "../registry/registry-store"
import { destinacaoDaSala, usoFixoDaSala } from "../uses/uses-store"

export type CelulaMapa = {

  turmas: Turma[]

  usoFixo: string | null

  destinacao: string | null

  cursos: string[]
}

export type LinhaMapa = {
  sala: Sala
  celulas: Record<Turno, CelulaMapa>
}

function celulaDaSala(sala: Sala, turno: Turno, turmas: Turma[]): CelulaMapa {
  const naSala = turmas.filter((t) => t.sala === sala.codigo && t.turno === turno)
  const uso = usoFixoDaSala(sala.codigo, turno)
  const destinacao = destinacaoDaSala(sala.codigo, turno)
  return {
    turmas: naSala,
    usoFixo: uso?.atividade ?? null,
    destinacao: destinacao?.curso ?? null,
    cursos: [
      ...new Set([
        ...naSala.map((t) => t.curso),
        ...(destinacao ? [destinacao.curso] : []),
      ]),
    ],
  }
}

export function linhasDoMapa({
  bloco = "",
  curso = "",
  turmas,
}: {
  bloco?: string
  curso?: string
  turmas: Turma[]
}): LinhaMapa[] {
  return salasAtuais()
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
        ordemTurno.some((turno) => linha.celulas[turno].cursos.includes(curso)),
    )
}

export function alunosDaCelula(celula: CelulaMapa): number | null {
  const quantidades = celula.turmas
    .map((t) => quantidadeDaTurma(t))
    .filter((n): n is number => n != null)
  if (!quantidades.length) return null
  return quantidades.reduce((total, n) => total + n, 0)
}

export function textoCelulaMapa(celula: CelulaMapa, sala: Sala): string {
  if (celula.turmas.length) return celula.turmas.map((t) => t.codigo).join(", ")
  if (celula.usoFixo) return celula.usoFixo
  if (celula.destinacao) return celula.destinacao
  if (sala.tipo === "Laboratório") return "laboratório"
  return "livre"
}

export function observacaoDaCelula(celula: CelulaMapa, sala: Sala): string {
  const alunos = alunosDaCelula(celula)
  if (celula.usoFixo) return "Uso fixo"
  if (sala.tipo === "Laboratório") return "Laboratório (horário oficial)"
  if (celula.destinacao && !celula.turmas.length) return "Destinada ao curso"
  if (celula.turmas.length && sala.cadeiras != null && alunos != null && alunos > sala.cadeiras)
    return "Acima da capacidade"
  return ""
}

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
