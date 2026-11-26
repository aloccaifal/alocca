/** O uso das salas em CSV, para abrir no Excel. Funções puras; só `baixarCsvDoUso` toca o navegador. */
import type { disponibilidade } from "@aloca/contracts"

import { codigoDaTurma } from "../classes/logic"
import type { FiltrosDoUso } from "./usage-filters"

/** Fração em porcentagem inteira, como número para a planilha somar; vazio sem dado. */
const pct = (valor: number | null) => (valor === null ? "" : String(Math.round(valor * 100)))

/**
 * Célula do CSV: entre aspas quando tem o separador, aspas ou quebra de linha. O texto que começa
 * como fórmula ganha um apóstrofo, para a planilha não executar o que veio do cadastro (CWE-1236).
 */
function celula(valor: string): string {
  const seguro = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor
  return /[;"\r\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro
}

/**
 * As salas na ordem da tela (todas as páginas) e, depois de uma linha vazia, as turmas com sobra de
 * cadeiras. Ponto e vírgula, que é o que o Excel em português espera; o BOM faz ele ler os acentos.
 */
export function csvDoUso(uso: disponibilidade.UsoDasSalas, salas: disponibilidade.UsoDaSalaNoSemestre[]): string {
  const linhas: string[][] = [
    ["Sala", "Bloco", "Cadeiras", "Taxa de uso (%)", "Faixas com uso", "Faixas da semana", "Aproveitamento (%)"],
    ...salas.map(({ sala, indicadores }) => [
      sala.codigo,
      sala.bloco.sigla,
      sala.capacidade === null ? "?" : String(sala.capacidade),
      pct(indicadores.taxaDeUso),
      String(indicadores.faixasComUso),
      String(indicadores.faixasDaSemana),
      pct(indicadores.aproveitamento),
    ]),
  ]
  if (uso.turmasComSobra.length) {
    linhas.push(
      [],
      ["Turma com sobra de cadeiras", "Alunos considerados", "Sala", "Cadeiras"],
      ...uso.turmasComSobra.map((t) => [codigoDaTurma(t.turma.nome), String(t.quantidade), t.sala.codigo, String(t.sala.capacidade)]),
    )
  }
  return `﻿${linhas.map((l) => l.map(celula).join(";")).join("\r\n")}\r\n`
}

/** `uso_salas_2026.1_laboratorios_bpri.csv`: o semestre, o tipo e o bloco do recorte. */
export function nomeDoCsvDoUso(semestre: string, filtros: FiltrosDoUso, blocos: { id: number; sigla: string }[]): string {
  const partes = ["uso_salas", semestre, filtros.tipo === "laboratorio" ? "laboratorios" : "salas_convencionais"]
  const bloco = blocos.find((b) => b.id === filtros.blocoId)
  if (bloco) partes.push(bloco.sigla.toLowerCase().replace(/[^a-z0-9]+/g, "_"))
  return `${partes.join("_")}.csv`
}

export function baixarCsvDoUso(nome: string, conteudo: string) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([conteudo], { type: "text/csv;charset=utf-8" }))
  link.download = nome
  link.click()
  URL.revokeObjectURL(link.href)
}
