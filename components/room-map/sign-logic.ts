/**
 * A placa de uma sala é a semana típica dela, como o serviço a devolve (`gradeDaSala`): cada faixa de
 * cada dia com a aula ou o uso fixo. Aqui só se monta a tabela: juntar faixas seguidas da mesma aula numa
 * célula e nomear o que a placa mostra. Quem está na sala, e por quê, é do serviço.
 */
import type { disponibilidade } from "@aloca/contracts"

export type CelulaPlaca = {
  disciplina: string
  /** A turma, ou "Uso fixo do turno". */
  sub: string
  fixo: boolean
  /** Quantas faixas seguidas a célula ocupa. */
  span: number
}

export type CelulaDaLinha = { tipo: "livre" } | { tipo: "bloco"; celula: CelulaPlaca } | null

export type LinhaPlaca = {
  ordem: number
  inicio: string
  fim: string
  /** Uma por dia da grade; `null` é a faixa que a célula de cima já cobre. */
  celulas: CelulaDaLinha[]
}

const NOMES_DOS_DIAS: Record<number, string> = { 1: "Segunda", 2: "Terça", 3: "Quarta", 4: "Quinta", 5: "Sexta", 6: "Sábado" }

export const nomeDoDia = (dia: number) => NOMES_DOS_DIAS[dia] ?? `Dia ${dia}`

type Ocorrencia = { chave: string; disciplina: string; sub: string; fixo: boolean }

function ocorrenciaDa(celula: disponibilidade.CelulaDaGrade | undefined): Ocorrencia | null {
  const uso = celula?.usos.find((u) => u.tipo === "aula") ?? celula?.usos[0]
  if (!uso) return null
  if (uso.tipo === "aula") return { chave: `a|${uso.turma.id}|${uso.disciplina}`, disciplina: uso.disciplina, sub: uso.turma.nome, fixo: false }
  return { chave: `f|${uso.atividade}`, disciplina: uso.atividade, sub: "Uso fixo do turno", fixo: true }
}

/** As linhas da placa num turno: uma por faixa, com as faixas seguidas da mesma aula juntas por dia. */
export function linhasDaPlaca(grade: disponibilidade.GradeDaSala, turno: disponibilidade.TurnoDaGrade): LinhaPlaca[] {
  const faixas = [...turno.faixas].sort((a, b) => a.ordem - b.ordem)
  const porDia = grade.dias.map((dia) => {
    const celulas: CelulaDaLinha[] = []
    let dono: { celula: CelulaPlaca; chave: string } | null = null
    for (const faixa of faixas) {
      const ocorrencia = ocorrenciaDa(grade.celulas.find((c) => c.dia === dia && c.faixaId === faixa.id))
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
      const celula: CelulaPlaca = { disciplina: ocorrencia.disciplina, sub: ocorrencia.sub, fixo: ocorrencia.fixo, span: 1 }
      celulas.push({ tipo: "bloco", celula })
      dono = { celula, chave: ocorrencia.chave }
    }
    return celulas
  })
  return faixas.map((faixa, i) => ({ ordem: faixa.ordem, inicio: faixa.inicio, fim: faixa.fim, celulas: porDia.map((dia) => dia[i]) }))
}

/** A sala tem aula ou uso fixo em alguma faixa da semana. */
export function temUso(grade: disponibilidade.GradeDaSala): boolean {
  return grade.celulas.some((c) => c.usos.length > 0)
}

/** Os turnos em que a sala tem aula ou uso fixo. */
export function turnosComUso(grade: disponibilidade.GradeDaSala): disponibilidade.TurnoDaGrade[] {
  return grade.turnos.filter((t) => grade.celulas.some((c) => c.usos.length > 0 && t.faixas.some((f) => f.id === c.faixaId)))
}

/** "Intervalo entre turnos · 12:30 às 13:00", ou sem o horário se ele sairia ao contrário. */
export function rotuloDoIntervalo(anterior: disponibilidade.TurnoDaGrade, proximo: disponibilidade.TurnoDaGrade): string {
  const fim = anterior.faixas.at(-1)?.fim
  const inicio = proximo.faixas[0]?.inicio
  return fim && inicio && fim < inicio ? `Intervalo entre turnos · ${fim} às ${inicio}` : "Intervalo entre turnos"
}

export function nomeDoArquivoDaPlaca(codigo: string, semestre: string): string {
  return `placa_${codigo}_${semestre}.pdf`
}

export function nomeDoArquivoDasPlacas(semestre: string, bloco?: string): string {
  return `placas_${semestre}${bloco ? `_${bloco}` : ""}.pdf`
}

/** O arquivo da grade semanal: da sala, ou do bloco quando sai o bloco inteiro (RF069). */
export function nomeDoArquivoDaGrade(semestre: string, alvo: string): string {
  return `grade_${alvo}_${semestre}.pdf`
}
