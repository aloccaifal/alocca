/**
 * A placa de uma sala é a semana típica dela, como o serviço a devolve (`gradeDaSala`): cada faixa de
 * cada dia com a aula ou o uso fixo e, na faixa livre, por que a turma da sala não está nela (RF068). Aqui só
 * se monta a tabela: juntar faixas seguidas da mesma aula numa célula e nomear o que a placa mostra. Quem
 * está na sala, e por quê, é do serviço.
 */
import { disponibilidade } from "@aloca/contracts"

export type CelulaPlaca = {
  disciplina: string
  /** A turma, ou "Uso fixo do turno". */
  sub: string
  fixo: boolean
  /** Quantas faixas seguidas a célula ocupa. */
  span: number
}

/**
 * A faixa livre, a aula ou o uso fixo (`bloco`), ou a faixa livre que diz por que a turma da sala não está
 * nela (`marca`: em laboratório, numa disciplina fora da sala, em outra sala ou com aula vaga).
 */
export type CelulaDaLinha = { tipo: "livre" } | { tipo: "bloco"; celula: CelulaPlaca } | { tipo: "marca"; celula: CelulaPlaca } | null

export type LinhaPlaca = {
  ordem: number
  inicio: string
  fim: string
  /** Uma por dia da grade; `null` é a faixa que a célula de cima já cobre. */
  celulas: CelulaDaLinha[]
}

const NOMES_DOS_DIAS: Record<number, string> = { 1: "Segunda", 2: "Terça", 3: "Quarta", 4: "Quinta", 5: "Sexta", 6: "Sábado" }

export const nomeDoDia = (dia: number) => NOMES_DOS_DIAS[dia] ?? `Dia ${dia}`

type Ocorrencia = { chave: string; disciplina: string; sub: string; fixo: boolean; marca?: boolean }

function ocorrenciaDa(celula: disponibilidade.CelulaDaGrade | undefined): Ocorrencia | null {
  const uso = celula?.usos.find((u) => u.tipo === "aula") ?? celula?.usos[0]
  if (!uso) {
    const livre = celula?.livrePor[0]
    if (!livre) return null
    const { rotulo, detalhe } = disponibilidade.marcaDaFaixaLivre(livre)
    return { chave: `m|${rotulo}|${detalhe}`, disciplina: rotulo, sub: detalhe, fixo: false, marca: true }
  }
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
      celulas.push(ocorrencia.marca ? { tipo: "marca", celula } : { tipo: "bloco", celula })
      dono = { celula, chave: ocorrencia.chave }
    }
    return celulas
  })
  return faixas.map((faixa, i) => ({ ordem: faixa.ordem, inicio: faixa.inicio, fim: faixa.fim, celulas: porDia.map((dia) => dia[i]) }))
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

/**
 * A rota que gera as placas no servidor (A6): de uma sala, de um bloco ou de todas as salas ativas; com
 * `soComUso`, só as salas com aula ou uso fixo na semana.
 */
export function urlDasPlacas({ salaId, blocoId, soComUso }: { salaId?: number; blocoId?: number; soComUso?: boolean }): string {
  const busca = new URLSearchParams()
  if (salaId !== undefined) busca.set("sala", String(salaId))
  else if (blocoId !== undefined) busca.set("bloco", String(blocoId))
  if (soComUso) busca.set("soComUso", "1")
  return busca.size ? `/api/documentos/placas?${busca}` : "/api/documentos/placas"
}

/** O arquivo da grade semanal: da sala, ou do bloco quando sai o bloco inteiro (RF069). */
export function nomeDoArquivoDaGrade(semestre: string, alvo: string): string {
  return `grade_${alvo}_${semestre}.pdf`
}
