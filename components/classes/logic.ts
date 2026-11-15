import { TODAS, type FiltroNeutro } from "../shared/filter-neutral"
import {
  cadeirasDaTurma,
  ordemTurno,
  situacaoDaTurma,
  type Situacao,
  type Turma,
} from "./classes-data"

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
  situacao: Situacao | FiltroNeutro
}

const colador = new Intl.Collator("pt-BR")

function normaliza(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

export function combinaComBusca(turma: Turma, termo: string): boolean {
  const alvo = normaliza(termo)
  if (!alvo) return true
  return [turma.codigo, turma.curso, turma.sala ?? ""].some((campo) =>
    normaliza(campo).includes(alvo),
  )
}

export function filtrarTurmas(
  turmas: Turma[],
  filtro: FiltroTurmas,
): Turma[] {
  return turmas.filter(
    (t) =>
      combinaComBusca(t, filtro.termo) &&
      (filtro.curso === TODAS || t.curso === filtro.curso) &&
      (filtro.turno === TODAS || t.turno === filtro.turno) &&
      (filtro.situacao === TODAS || situacaoDaTurma(t) === filtro.situacao),
  )
}

const ordemSituacao: Record<Situacao, number> = {
  "sem-sala": 0,
  "sem-estimativa": 1,
  "acima-capacidade": 2,
  "sobra-cadeiras": 3,
  alocada: 4,
}

export function emOrdem(turmas: Turma[], ordem: Ordem | null): Turma[] {
  if (!ordem) return turmas

  const sinal = ordem.direcao === "asc" ? 1 : -1

  if (ordem.coluna === "turno") {
    return [...turmas].sort(
      (a, b) =>
        (ordemTurno.indexOf(a.turno) - ordemTurno.indexOf(b.turno)) * sinal,
    )
  }

  if (ordem.coluna === "situacao") {
    return [...turmas].sort(
      (a, b) =>
        (ordemSituacao[situacaoDaTurma(a)] -
          ordemSituacao[situacaoDaTurma(b)]) *
        sinal,
    )
  }

  const numerica = ordem.coluna === "alunos" || ordem.coluna === "cadeiras"

  const chave = (
    t: Turma,
    coluna: ColunaOrdenavel,
  ): string | number | null => {
    switch (coluna) {
      case "codigo":
        return t.codigo
      case "curso":
        return t.curso
      case "sala":
        return t.sala ?? null
      case "alunos":
        return t.alunos ?? null
      case "cadeiras":
        return cadeirasDaTurma(t)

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
