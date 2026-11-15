import { horariosOcupados } from "../allocation/logic"
import { gradeDaTurma, type AulaGrade } from "./detail-logic"
import type { Dia } from "./detail-data"
import type { AulaManual, Turma, Turno } from "./classes-data"

export type { AulaManual }

export type PropostaAula = AulaManual & {
  turno: Turno

  dia: Dia

  faixas: number[]

  substituindo?: string
}

export type ConferenciaAula = {

  bloqueio: string | null

  destino: "grade" | "sem-sala"

  aviso: string | null
}

export function chaveFaixa(dia: string, periodo: number): string {
  return `${dia}-${periodo}`
}

export function localDaCelula(aula: AulaGrade): string {
  if (aula.tipo === "fora") return "fora"
  if (aula.tipo === "laboratorio") return aula.sala ?? "referencia"
  return "referencia"
}

export function faixasDaDisciplina(turma: Turma, disciplina: string): AulaGrade[] {
  return gradeDaTurma(turma).filter(
    (a) => a.tipo !== "vaga" && a.disciplina === disciplina,
  )
}

export function conferirAula({
  turma,
  turmas,
  proposta,
}: {
  turma: Turma
  turmas: Turma[]
  proposta: PropostaAula
}): ConferenciaAula {
  if (!proposta.disciplina.trim())
    return {
      bloqueio: "Informe a disciplina da aula.",
      destino: "grade",
      aviso: null,
    }

  if (proposta.faixas.length === 0)
    return {
      bloqueio: "Escolha ao menos uma faixa de horário.",
      destino: "grade",
      aviso: null,
    }

  if (proposta.turno !== turma.turno)
    return {
      bloqueio: null,
      destino: "sem-sala",
      aviso:
        "Aula de contraturno. Fora do turno da turma, ela entra sem sala e vai para Encaixes e pendências.",
    }

  const grade = gradeDaTurma(turma)
  for (const periodo of proposta.faixas) {
    if (chaveFaixa(proposta.dia, periodo) === proposta.substituindo) continue
    const existente = grade.find(
      (a) => a.dia === proposta.dia && a.periodo === periodo,
    )
    if (existente && existente.tipo !== "vaga")
      return {
        bloqueio: `A turma já tem ${existente.disciplina} na ${periodo}ª aula de ${proposta.dia.toLowerCase()}. Uma turma não ocupa duas vezes o mesmo horário.`,
        destino: "grade",
        aviso: null,
      }
  }

  if (proposta.local === "referencia" && turma.sala) {
    const ocupados = horariosOcupados(turma.sala, turma, turmas)
    const tomadas = proposta.faixas.filter((p) =>
      ocupados.has(chaveFaixa(proposta.dia, p)),
    )
    if (tomadas.length)
      return {
        bloqueio: null,
        destino: "sem-sala",
        aviso: `${turma.sala} já está tomada na ${tomadas
          .map((p) => `${p}ª`)
          .join(" e ")} aula de ${proposta.dia.toLowerCase()}. A aula entra sem sala e vai para Encaixes e pendências.`,
      }
  }

  if (proposta.local === "referencia" && !turma.sala)
    return {
      bloqueio: null,
      destino: "grade",
      aviso:
        "A turma está sem sala de referência — a aula entra na grade e recebe a sala quando a turma for alocada.",
    }

  return { bloqueio: null, destino: "grade", aviso: null }
}
