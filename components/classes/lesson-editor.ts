import { horariosOcupados } from "../allocation/logic"
import { gradeDaTurma, type AulaGrade } from "./detail-logic"
import type { Dia } from "./detail-data"
import type { AulaManual, Turma, Turno } from "./classes-data"
import type { PropostaDoBanco } from "./acoes"
import { chaveDoNome, docentesDoTexto } from "@/lib/turmas/nome"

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

const diasDoBanco = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"]

/**
 * A aula da tela nos ids do banco: o dia vira 1 (segunda) a 6 (sábado), cada faixa vira o
 * id da faixa de mesma ordem no turno escolhido (o da turma ou o contraturno), e a disciplina é a da turma de mesmo nome. Sem
 * disciplina de mesmo nome, ela é nova e não leva `disciplinaTurmaId`. O local que não é
 * a sala de referência nem fora da sala é o nome do laboratório no horário.
 */
export function propostaDoBanco(
  proposta: PropostaAula,
  ctx: {
    turmaId: number
    disciplinas: { id: number; disciplina: string }[]
    /** Os turnos do semestre, com as faixas. */
    turnos: { nome: string; faixas: { id: number; ordem: number }[] }[]
    aulaId?: number
  },
): PropostaDoBanco {
  const nome = proposta.disciplina.trim()
  const disciplina = ctx.disciplinas.find((d) => chaveDoNome(d.disciplina) === chaveDoNome(nome))
  const doTurno = ctx.turnos.find((t) => t.nome === proposta.turno)?.faixas ?? []
  const faixaIds = proposta.faixas.flatMap((ordem) => doTurno.find((f) => f.ordem === ordem)?.id ?? [])
  return {
    turmaId: ctx.turmaId,
    ...(ctx.aulaId !== undefined ? { aulaId: ctx.aulaId } : {}),
    ...(disciplina ? { disciplinaTurmaId: disciplina.id } : {}),
    disciplina: nome,
    docentes: docentesDoTexto(proposta.docente),
    diaSemana: diasDoBanco.indexOf(proposta.dia) + 1,
    faixaIds,
    laboratorioNoHorario: proposta.local === "referencia" || proposta.local === "fora" ? null : proposta.local,
  }
}
