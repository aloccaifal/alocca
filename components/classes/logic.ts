import { TODAS, type FiltroNeutro } from "../shared/filter-neutral"
import type { alocacao } from "@aloca/contracts"

import { codigoDaTurma as codigoDoNome } from "@/lib/turmas/nome"
import { ordemTurno } from "./classes-data"

type Turma = alocacao.TurmaDaLista

export type ColunaOrdenavel =
  | "codigo"
  | "curso"
  | "turno"
  | "alunos"
  | "sala"
  | "cadeiras"
  | "situacao"

export type Ordem = { coluna: ColunaOrdenavel; direcao: "asc" | "desc" }

export type FiltroTurmas = {

  termo: string
  curso: string | FiltroNeutro
  turno: string | FiltroNeutro
  situacao: alocacao.SituacaoDaTurma | FiltroNeutro
}

const colador = new Intl.Collator("pt-BR")

function normaliza(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

/** O nome da turma traz o turno no fim ("211C Manhã"); a tela mostra só o código. */
export function codigoDaTurma(nome: string): string {
  return codigoDoNome(nome)
}

export function combinaComBusca(turma: Turma, termo: string): boolean {
  const alvo = normaliza(termo)
  if (!alvo) return true
  return [codigoDaTurma(turma.nome), turma.curso.nome, turma.salaReferencia?.codigo ?? ""].some((campo) =>
    normaliza(campo).includes(alvo),
  )
}

export function filtrarTurmas(turmas: Turma[], filtro: FiltroTurmas): Turma[] {
  return turmas.filter(
    (t) =>
      combinaComBusca(t, filtro.termo) &&
      (filtro.curso === TODAS || t.curso.nome === filtro.curso) &&
      (filtro.turno === TODAS || t.turno.nome === filtro.turno) &&
      (filtro.situacao === TODAS || t.situacao === filtro.situacao),
  )
}

const ordemSituacao: Record<alocacao.SituacaoDaTurma, number> = {
  sem_sala: 0,
  sem_estimativa: 1,
  acima_da_capacidade: 2,
  sobra_de_cadeiras: 3,
  alocada: 4,
}

/** Turno fora da ordem do dia (um cadastrado depois) vai para o fim. */
function posicaoDoTurno(nome: string): number {
  const i = ordemTurno.findIndex((t) => t === nome)
  return i === -1 ? ordemTurno.length : i
}

export function emOrdem(turmas: Turma[], ordem: Ordem | null): Turma[] {
  if (!ordem) return turmas

  const sinal = ordem.direcao === "asc" ? 1 : -1

  if (ordem.coluna === "turno") {
    return [...turmas].sort(
      (a, b) => (posicaoDoTurno(a.turno.nome) - posicaoDoTurno(b.turno.nome)) * sinal,
    )
  }

  if (ordem.coluna === "situacao") {
    return [...turmas].sort((a, b) => (ordemSituacao[a.situacao] - ordemSituacao[b.situacao]) * sinal)
  }

  const numerica = ordem.coluna === "alunos" || ordem.coluna === "cadeiras"

  const chave = (t: Turma, coluna: ColunaOrdenavel): string | number | null => {
    switch (coluna) {
      case "codigo":
        return codigoDaTurma(t.nome)
      case "curso":
        return t.curso.nome
      case "sala":
        return t.salaReferencia?.codigo ?? null
      case "alunos":
        return t.quantidadeConsiderada
      case "cadeiras":
        return t.salaReferencia?.capacidade ?? null
      default:
        return null
    }
  }

  return [...turmas].sort((a, b) => {
    const va = chave(a, ordem.coluna)
    const vb = chave(b, ordem.coluna)
    if (va === null && vb !== null) return 1
    if (vb === null && va !== null) return -1
    if (numerica) return ((va as number) - (vb as number)) * sinal
    return colador.compare(String(va), String(vb)) * sinal
  })
}

export function proximaOrdem(
  ordem: Ordem | null,
  coluna: ColunaOrdenavel,
): Ordem | null {
  if (!ordem || ordem.coluna !== coluna) return { coluna, direcao: "asc" }
  if (ordem.direcao === "asc") return { coluna, direcao: "desc" }
  return null
}

export function rotuloTotalTurmas(quantidade: number): string {
  return quantidade === 1 ? "1 turma" : `${quantidade} turmas`
}
