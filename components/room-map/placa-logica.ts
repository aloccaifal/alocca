import type { Sala } from "../allocation/rooms-data"
import { ordemTurno, type Turma, type Turno } from "../classes/classes-data"
import { gradeDaTurma } from "../classes/detail-logic"
import { dias, docentePorDisciplina, horariosPorTurno } from "../classes/detail-data"
import { aulasSemSala } from "../fits/fits-data"
import { usoFixoDaSala } from "../uses/uses-store"

const DURACAO_DA_AULA = 50

export type CelulaPlaca = {
  disciplina: string
  sub: string
  docente: string | null
  fixo: boolean
  span: number
}

export type CelulaDaLinha = { tipo: "livre" } | { tipo: "bloco"; celula: CelulaPlaca } | null

export type LinhaPlaca = {
  periodo: number
  inicio: string
  fim: string
  celulas: CelulaDaLinha[]
}

type Ocorrencia = {
  chave: string
  disciplina: string
  sub: string
  docente: string | null
  fixo: boolean
}

const faixaDe = (periodo: number, total: number) =>
  periodo >= 1 && periodo <= total ? periodo - 1 : -1

export function horarioDe(horario: string): string {
  return horario.replace("h", ":")
}

export function fimDaFaixa(horario: string): string {
  const [hora, minuto] = horario.split("h").map(Number)
  const total = hora * 60 + minuto + DURACAO_DA_AULA
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`
}

export function rotuloDoIntervalo(anterior: Turno, proximo: Turno): string {
  const faixasAnteriores = horariosPorTurno[anterior]
  const fim = fimDaFaixa(faixasAnteriores[faixasAnteriores.length - 1].horario)
  const inicio = horarioDe(horariosPorTurno[proximo][0].horario)
  const [fh, fm] = fim.split(":").map(Number)
  const [ih, im] = inicio.split(":").map(Number)
  return fh * 60 + fm < ih * 60 + im
    ? `Intervalo entre turnos · ${fim} às ${inicio}`
    : "Intervalo entre turnos"
}

export function ocorrenciasDaSala(
  sala: Sala,
  turno: Turno,
  turmas: Turma[],
  encaixes: Record<string, string>,
): (Ocorrencia | null)[][] {
  const total = horariosPorTurno[turno].length
  const grade: (Ocorrencia | null)[][] = dias.map(() =>
    Array.from({ length: total }, () => null),
  )

  const uso = usoFixoDaSala(sala.codigo, turno)
  if (uso) {
    const fixo: Ocorrencia = {
      chave: `f|${uso.atividade}`,
      disciplina: uso.atividade,
      sub: "Uso fixo do turno",
      docente: null,
      fixo: true,
    }
    for (const dia of grade) {
      for (let i = 0; i < total; i++) dia[i] = fixo
    }
  }

  for (const turma of turmas) {
    if (turma.turno !== turno) continue
    for (const aula of gradeDaTurma(turma)) {
      if (aula.sala !== sala.codigo) continue
      const d = dias.indexOf(aula.dia)
      const f = faixaDe(aula.periodo, total)
      if (d < 0 || f < 0) continue
      grade[d][f] = {
        chave: `a|${turma.id}|${aula.disciplina}`,
        disciplina: aula.disciplina,
        sub: turma.codigo,
        docente: aula.docente ?? docentePorDisciplina[aula.disciplina] ?? null,
        fixo: false,
      }
    }
  }

  for (const aula of aulasSemSala) {
    if (aula.turno !== turno || encaixes[aula.id] !== sala.codigo) continue
    const d = dias.indexOf(aula.dia)
    if (d < 0) continue
    for (const faixa of aula.faixas) {
      const f = faixaDe(faixa, total)
      if (f < 0) continue
      grade[d][f] = {
        chave: `a|${aula.turma ?? aula.nome}|${aula.disciplina}`,
        disciplina: aula.disciplina,
        sub: aula.turma ?? aula.nome ?? "encaixe",
        docente: null,
        fixo: false,
      }
    }
  }

  return grade
}

export function linhasDaPlaca({
  sala,
  turno,
  turmas,
  encaixes,
}: {
  sala: Sala
  turno: Turno
  turmas: Turma[]
  encaixes: Record<string, string>
}): LinhaPlaca[] {
  const horarios = horariosPorTurno[turno]
  const grade = ocorrenciasDaSala(sala, turno, turmas, encaixes)

  const porDia = grade.map((dia) => {
    const celulas: CelulaDaLinha[] = []
    let dono: { celula: CelulaPlaca; chave: string } | null = null
    for (const ocorrencia of dia) {
      if (!ocorrencia) {
        celulas.push({ tipo: "livre" })
        dono = null
        continue
      }
      if (dono && dono.chave === ocorrencia.chave) {
        dono.celula.span += 1
        celulas.push(null)
        continue
      }
      const celula: CelulaPlaca = {
        disciplina: ocorrencia.disciplina,
        sub: ocorrencia.sub,
        docente: ocorrencia.docente,
        fixo: ocorrencia.fixo,
        span: 1,
      }
      celulas.push({ tipo: "bloco", celula })
      dono = { celula, chave: ocorrencia.chave }
    }
    return celulas
  })

  return horarios.map((faixa, indice) => ({
    periodo: faixa.periodo,
    inicio: horarioDe(faixa.horario),
    fim: fimDaFaixa(faixa.horario),
    celulas: porDia.map((dia) => dia[indice]),
  }))
}

export function turnosComAula({
  sala,
  turmas,
  encaixes,
}: {
  sala: Sala
  turmas: Turma[]
  encaixes: Record<string, string>
}): Turno[] {
  return ordemTurno.filter((turno) =>
    ocorrenciasDaSala(sala, turno, turmas, encaixes).some((dia) => dia.some(Boolean)),
  )
}

export function nomeDoArquivoDaPlaca(codigo: string, semestre: string): string {
  return `placa_${codigo}_${semestre}.pdf`
}

export function nomeDoArquivoDasPlacas(semestre: string, bloco?: string): string {
  return `placas_${semestre}${bloco ? `_${bloco}` : ""}.pdf`
}
