import type { Tom } from "@/components/shared/status-chip"

import type { MedicaoItem } from "../allocation/rooms-data"

export type GrupoVistoria = "" | "rascunho" | "pendente" | "defeito" | "semcap"

export const gruposRotulo: { valor: GrupoVistoria; rotulo: string }[] = [
  { valor: "", rotulo: "Todas" },
  { valor: "rascunho", rotulo: "Em andamento" },
  { valor: "pendente", rotulo: "Pendentes" },
  { valor: "defeito", rotulo: "Com defeito" },
  { valor: "semcap", rotulo: "Sem cadeiras informadas" },
]

export type MedidaParcial = {
  cadeirasTotal: number | null
  cadeirasProblema: number
  observacoes: string
  itens: Record<string, MedicaoItem>
}

export function cadeirasEmUso(total: number | null, problema: number): number | null {
  if (total == null) return null
  return total - problema
}

export function conferirVistoria(medida: MedidaParcial): {
  erros: string[]
  naoVerificadas: number
  capacidade: number | null
  bloqueio: string | null
} {
  const erros: string[] = []
  const capacidade = cadeirasEmUso(medida.cadeirasTotal, medida.cadeirasProblema)

  if (medida.cadeirasTotal != null && capacidade != null && capacidade < 0) {
    erros.push("cadeiras")
  }

  let naoVerificadas = 0
  for (const [nome, item] of Object.entries(medida.itens)) {
    if (item.total - item.problema - item.naoVerificado < 0) erros.push(nome)
    naoVerificadas += item.naoVerificado
  }

  const bloqueio =
    medida.cadeirasTotal == null
      ? "Informe o total de cadeiras."
      : erros.length
        ? "Corrija as quantidades destacadas."
        : naoVerificadas
          ? "Há unidades não verificadas. Confira ou salve como rascunho."
          : null

  return { erros, naoVerificadas, capacidade: capacidade != null && capacidade >= 0 ? capacidade : null, bloqueio }
}

export function avisoCapacidade(
  total: number | null,
  problema: number,
  antes: number | null,
): { texto: string; tom: "atencao" | "critico" | "ok" } {
  const emUso = cadeirasEmUso(total, problema)
  if (emUso == null) return { texto: "Informe o total de cadeiras presentes.", tom: "atencao" }
  if (emUso < 0)
    return { texto: "Há mais cadeiras com problema do que cadeiras presentes.", tom: "critico" }
  return {
    texto:
      `Capacidade considerada para alocação: ${emUso} ${emUso === 1 ? "cadeira" : "cadeiras"}` +
      (antes != null && antes !== emUso ? ` (antes, ${antes}).` : "."),
    tom: "ok",
  }
}

export function situacaoItem(item: MedicaoItem): { rotulo: string; tom: Tom } {
  const emUso = item.total - item.problema - item.naoVerificado
  if (emUso < 0) return { rotulo: "Soma maior que o total", tom: "critico" }
  if (!item.total) return { rotulo: "Não tem", tom: "neutro" }
  if (item.naoVerificado)
    return {
      rotulo: `${item.naoVerificado} ${item.naoVerificado === 1 ? "unidade não verificada" : "unidades não verificadas"}`,
      tom: "atencao",
    }
  if (item.problema)
    return { rotulo: `${item.problema} ${item.problema === 1 ? "unidade" : "unidades"} com problema`, tom: "critico" }
  return { rotulo: "Todos em uso", tom: "ok" }
}

/** A sala como a lista de vistoria a mostra: o cadastro do banco e a situação da vistoria no semestre (UC25). */
export type SalaDaVistoria = {
  id: number
  codigo: string
  bloco: { id: number; sigla: string; nome: string }
  capacidade: number | null
  defeitos: string[]
  ultimaVistoria: string | null
  situacao: "concluida" | "rascunho" | "pendente"
}

export function progressoPorBloco(salas: SalaDaVistoria[]): { sigla: string; ativas: number; feitas: number }[] {
  const porBloco = new Map<string, { ativas: number; feitas: number }>()
  for (const sala of salas) {
    const atual = porBloco.get(sala.bloco.sigla) ?? { ativas: 0, feitas: 0 }
    atual.ativas += 1
    if (sala.situacao === "concluida") atual.feitas += 1
    porBloco.set(sala.bloco.sigla, atual)
  }
  return [...porBloco.entries()].map(([sigla, n]) => ({ sigla, ...n })).sort((a, b) => a.sigla.localeCompare(b.sigla))
}

/** Como o serviço agrupa (`andamentoDaVistoria`): pendente é a sala sem vistoria concluída no semestre. */
const noGrupo = (sala: SalaDaVistoria, grupo: GrupoVistoria) => {
  if (grupo === "rascunho") return sala.situacao === "rascunho"
  if (grupo === "pendente") return sala.situacao !== "concluida"
  if (grupo === "defeito") return sala.defeitos.length > 0
  if (grupo === "semcap") return sala.capacidade == null
  return true
}

export function salasParaVistoria(
  salas: SalaDaVistoria[],
  { bloco, termo, grupo }: { bloco: string; termo: string; grupo: GrupoVistoria },
): SalaDaVistoria[] {
  const busca = termo.trim().toLowerCase()
  return salas.filter(
    (sala) =>
      (!bloco || sala.bloco.sigla === bloco) &&
      (!busca || sala.codigo.toLowerCase().includes(busca)) &&
      noGrupo(sala, grupo),
  )
}

export function gruposDeVistoria(salas: SalaDaVistoria[]): Record<GrupoVistoria, number> {
  const contados = Object.fromEntries(gruposRotulo.map((g) => [g.valor, 0])) as Record<GrupoVistoria, number>
  for (const sala of salas) {
    for (const { valor } of gruposRotulo) {
      if (noGrupo(sala, valor)) contados[valor] += 1
    }
  }
  return contados
}
