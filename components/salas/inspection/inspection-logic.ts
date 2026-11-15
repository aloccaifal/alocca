import type { Tom } from "@/components/salas/status-chip"

import { defeitosDaSala } from "../allocation/logic"
import type { MedicaoItem, Sala } from "../allocation/rooms-data"
import type { RascunhoVistoria } from "../registry/registry-store"

/**
 * A conferência da vistoria. O que a pessoa escreve no formulário é contado aqui,
 * fora da tela: a soma que não fecha, o que não foi verificado e a capacidade que
 * resulta da contagem são números que a alocação vai usar depois.
 */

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

/** O veredito da tela: o que impede concluir, o que ficou por conferir e a capacidade medida. */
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

/** O que a tela diz sobre a capacidade medida, antes de ela virar a capacidade da sala. */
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

/** Quantas salas ativas de cada bloco já foram medidas — é o que a barra de progresso mostra. */
export function progressoPorBloco(salas: Sala[]): { sigla: string; ativas: number; feitas: number }[] {
  const porBloco = new Map<string, { ativas: number; feitas: number }>()
  for (const sala of salas) {
    if (sala.situacao !== "Ativa") continue
    const atual = porBloco.get(sala.bloco) ?? { ativas: 0, feitas: 0 }
    atual.ativas += 1
    if (sala.vistoria) atual.feitas += 1
    porBloco.set(sala.bloco, atual)
  }
  return [...porBloco.entries()].map(([sigla, n]) => ({ sigla, ...n }))
}

const ativas = (salas: Sala[]) => salas.filter((s) => s.situacao === "Ativa")

const noGrupo = (sala: Sala, rascunho: RascunhoVistoria | undefined, grupo: GrupoVistoria) => {
  if (grupo === "rascunho") return Boolean(rascunho)
  if (grupo === "pendente") return !sala.vistoria
  if (grupo === "defeito") return defeitosDaSala(sala).length > 0
  if (grupo === "semcap") return sala.cadeiras == null
  return true
}

export function salasParaVistoria(
  salas: Sala[],
  rascunhos: Record<string, RascunhoVistoria>,
  { bloco, termo, grupo }: { bloco: string; termo: string; grupo: GrupoVistoria },
): Sala[] {
  const busca = termo.trim().toLowerCase()
  return ativas(salas).filter(
    (sala) =>
      (!bloco || sala.bloco === bloco) &&
      (!busca || sala.codigo.toLowerCase().includes(busca)) &&
      noGrupo(sala, rascunhos[sala.codigo], grupo),
  )
}

export function gruposDeVistoria(
  salas: Sala[],
  rascunhos: Record<string, RascunhoVistoria>,
): Record<GrupoVistoria, number> {
  const contados = Object.fromEntries(gruposRotulo.map((g) => [g.valor, 0])) as Record<GrupoVistoria, number>
  for (const sala of ativas(salas)) {
    for (const { valor } of gruposRotulo) {
      if (noGrupo(sala, rascunhos[sala.codigo], valor)) contados[valor] += 1
    }
  }
  return contados
}
