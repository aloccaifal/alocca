/**
 * O mapa do banco como a tela o mostra. O texto da célula, as mudanças e a situação vêm do serviço
 * (RN42); aqui só se escolhe como escrever cada coisa. Funções puras, para o servidor e o cliente.
 */
import { mapa } from "@aloca/contracts"

import { codigoDaTurma } from "../classes/logic"

export type MapaDoBanco = mapa.MapaDoSemestre
export type CelulaDoBanco = mapa.CelulaDoMapa

/** O que a tela e o botão de divulgar precisam saber do mapa em relação à última versão divulgada. */
export type ResumoDoMapa = {
  /** O número da última versão divulgada; `null` sem versão. */
  versaoAtual: number | null
  /** As mudanças desde ela; `null` sem versão, ou quando a versão não tem a cópia do mapa. */
  mudancas: number | null
  situacao: mapa.SituacaoDoMapa
}

export function resumoDoMapa(m: MapaDoBanco): ResumoDoMapa {
  return {
    versaoAtual: m.ultimaVersao?.numero ?? null,
    mudancas: m.mudancasDesdeADivulgacao?.length ?? null,
    situacao: m.situacao,
  }
}

/** "2026-03-02" para "02/03/2026". */
export function dataEmDia(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split("-")
  return `${dia}/${mes}/${ano}`
}

/** A célula como no documento: o código das turmas (sem o turno, que é a coluna), a atividade, o curso, "laboratório" ou "livre". */
export function textoDaCelula(celula: CelulaDoBanco): string {
  if (celula.tipo === "turma") return celula.turmas.map((t) => codigoDaTurma(t.nome)).join(", ")
  return celula.conteudo
}

/** Os alunos considerados na célula: a soma das turmas; `null` quando nenhuma tem a quantidade. */
export function alunosDaCelula(celula: CelulaDoBanco): number | null {
  const quantidades = celula.turmas.map((t) => t.quantidadeConsiderada).filter((n): n is number => n !== null)
  return quantidades.length ? quantidades.reduce((total, n) => total + n, 0) : null
}

export function observacaoDaCelula(celula: CelulaDoBanco): string {
  if (celula.tipo === "turma") return celula.turmas.some((t) => t.acimaDaCapacidade) ? "Acima da capacidade" : ""
  if (celula.tipo === "livre") return ""
  return mapa.ROTULO_DO_TIPO_DE_CELULA[celula.tipo]
}

export function cursosDaCelula(celula: CelulaDoBanco): string[] {
  return [
    ...new Set([...celula.turmas.map((t) => t.curso.nome), ...(celula.destinacao && !celula.turmas.length ? [celula.destinacao.curso.nome] : [])]),
  ]
}

export type LinhaDaTabela = { bloco: string; sala: mapa.LinhaDoMapa["sala"]; celulas: CelulaDoBanco[] }

/** As salas do mapa em ordem, cada uma com o nome do bloco: a tabela as mostra numa lista só. */
export function linhasDoMapaDoBanco(m: MapaDoBanco): LinhaDaTabela[] {
  return m.blocos.flatMap((b) => b.andares.flatMap((a) => a.linhas.map((l) => ({ bloco: b.bloco.nome, sala: l.sala, celulas: l.celulas }))))
}

/** "Bloco Principal · Edificações · Manhã", ou "todos os …" onde não há filtro. */
export function escopoDoMapa(filtros: { bloco?: string; curso?: string; turno?: string }): string {
  return [filtros.bloco || "todos os blocos", filtros.curso || "todos os cursos", filtros.turno || "todos os turnos"].join(" · ")
}

/** Os filtros do mapa como a URL os guarda: ids do banco de bloco, curso e turno. */
export type FiltrosDaUrl = { blocoId?: number; cursoId?: number; turnoId?: number }

type Busca = Record<string, string | string[] | undefined>

function positivo(valor: string | string[] | undefined): number | undefined {
  const texto = Array.isArray(valor) ? valor[0] : valor
  if (!texto || !/^\d+$/.test(texto)) return undefined
  const n = Number(texto)
  return Number.isSafeInteger(n) && n > 0 ? n : undefined
}

/** Os filtros da URL; o que não vale é ignorado, em vez de recusar a página. */
export function filtrosDaBusca(busca: Busca): FiltrosDaUrl {
  const blocoId = positivo(busca.bloco)
  const cursoId = positivo(busca.curso)
  const turnoId = positivo(busca.turno)
  return {
    ...(blocoId === undefined ? {} : { blocoId }),
    ...(cursoId === undefined ? {} : { cursoId }),
    ...(turnoId === undefined ? {} : { turnoId }),
  }
}

/** A busca da URL para os filtros, sem o `?`; vazia quando nada filtra. */
export function buscaDosFiltros(filtros: FiltrosDaUrl): string {
  const busca = new URLSearchParams()
  if (filtros.blocoId !== undefined) busca.set("bloco", String(filtros.blocoId))
  if (filtros.cursoId !== undefined) busca.set("curso", String(filtros.cursoId))
  if (filtros.turnoId !== undefined) busca.set("turno", String(filtros.turnoId))
  return busca.toString()
}

