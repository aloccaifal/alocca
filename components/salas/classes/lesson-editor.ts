import { horariosOcupados } from "../allocation/logic"
import { gradeDaTurma, type AulaGrade } from "./detail-logic"
import type { Dia } from "./detail-data"
import type { AulaManual, Turma, Turno } from "./classes-data"

/**
 * Regra de incluir, alterar e excluir uma aula da grade (RN03), pura: a tela
 * monta a proposta, esta conferência diz se ela pode existir e onde ela vai
 * parar. Nada aqui escreve — quem guarda é a loja da aba.
 */

export type { AulaManual }

export type PropostaAula = AulaManual & {
  turno: Turno
  /** Nome do dia, como a grade escreve: "Quarta". */
  dia: Dia
  /** Períodos escolhidos (1ª, 2ª…), a mesma numeração da grade. */
  faixas: number[]
  /** Faixa da aula em edição — ela mesma não é conflito consigo mesma. */
  substituindo?: string
}

export type ConferenciaAula = {
  /** Texto escrito do impedimento. null = pode salvar. */
  bloqueio: string | null
  /** grade = entra na grade da semana; sem-sala = espera sala em Encaixes. */
  destino: "grade" | "sem-sala"
  /** O que a pessoa precisa saber antes de salvar. null = nada a dizer. */
  aviso: string | null
}

/** Uma faixa da semana tem nome: "Quarta-2". É também a chave da ocupação. */
export function chaveFaixa(dia: string, periodo: number): string {
  return `${dia}-${periodo}`
}

/**
 * Onde a aula acontece, dito pela própria célula: renomear uma disciplina tem de
 * escrever de novo cada faixa dela sem perder o lugar que ela tinha.
 */
export function localDaCelula(aula: AulaGrade): string {
  if (aula.tipo === "fora") return "fora"
  if (aula.tipo === "laboratorio") return aula.sala ?? "referencia"
  return "referencia"
}

/** As faixas onde uma disciplina acontece — alterar ou excluir muda todas elas. */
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

  /*
    Fora do turno da turma não há grade para escrever: a aula existe, mas fica
    sem sala até Encaixes. É o contraturno do protótipo.
  */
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

  /*
    A sala de referência é uma só por turno e as turmas se repartem nela: se
    outra turma já está com a sala naquela faixa, a aula nova não tem onde
    acontecer — entra como aula sem sala, não em cima da outra.
  */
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
