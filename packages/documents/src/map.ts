/**
 * O mapa de salas como documento (UC40; RF062 a RF064; RNF006, RNF009): o
 * PDF no leiaute do D.A.A e as planilhas em XLSX e CSV UTF-8.
 *
 * Os três formatos saem da mesma tabela: uma coluna por turno ou, com o mapa
 * filtrado por um turno, as colunas da turma, do curso, dos alunos e da
 * observação, como na tela de exportação do protótipo. O texto de cada célula
 * é o do serviço (RF063).
 */
import { documentos, mapa as m } from "@aloca/contracts"
import ExcelJS from "exceljs"

import { emBr, nomeDoArquivo, rotuloDoAndar } from "./common"
import { html } from "./html"
import { cabecalho, pagina, rodape } from "./page"

/** As salas de um bloco num andar, como as linhas da tabela. */
export interface GrupoDaTabela {
  bloco: string
  andar: string
  linhas: string[][]
}

export interface TabelaDoMapa {
  colunas: string[]
  grupos: GrupoDaTabela[]
  /** As colunas de número, alinhadas à direita. */
  numericas: Set<number>
}

const cadeirasDe = (linha: m.LinhaDoMapa) => (linha.sala.capacidade === null ? "?" : String(linha.sala.capacidade))

/** Os alunos considerados na célula: a soma das turmas; vazio quando nenhuma tem a quantidade. */
function alunosDa(celula: m.CelulaDoMapa) {
  const quantidades = celula.turmas.map((t) => t.quantidadeConsiderada).filter((n): n is number => n !== null)
  return quantidades.length ? String(quantidades.reduce((total, n) => total + n, 0)) : ""
}

function cursosDa(celula: m.CelulaDoMapa) {
  const cursos = celula.turmas.length ? celula.turmas.map((t) => t.curso.nome) : celula.destinacao ? [celula.destinacao.curso.nome] : []
  return [...new Set(cursos)].join(", ")
}

function observacaoDa(celula: m.CelulaDoMapa) {
  if (celula.tipo === "turma") return celula.turmas.some((t) => t.acimaDaCapacidade) ? "Acima da capacidade" : ""
  return celula.tipo === "livre" ? "" : m.ROTULO_DO_TIPO_DE_CELULA[celula.tipo]
}

/** A tabela do mapa, por bloco e andar (RF062). */
export function tabelaDoMapa(mapa: m.MapaDoSemestre): TabelaDoMapa {
  const porTurno = mapa.turnos.length === 1
  const colunas = porTurno
    ? ["Sala", "Cadeiras", "Turma", "Curso", "Alunos considerados", "Observação"]
    : ["Sala", "Cadeiras", ...mapa.turnos.map((t) => t.nome)]
  const grupos = mapa.blocos.flatMap((b) =>
    b.andares.map((a) => ({
      bloco: b.bloco.nome,
      andar: rotuloDoAndar(a.andar),
      linhas: a.linhas.map((linha) => {
        if (!porTurno) return [linha.sala.codigo, cadeirasDe(linha), ...linha.celulas.map((c) => c.conteudo)]
        const celula = linha.celulas[0]
        return [linha.sala.codigo, cadeirasDe(linha), celula.conteudo, cursosDa(celula), alunosDa(celula), observacaoDa(celula)]
      }),
    })),
  )
  return { colunas, grupos, numericas: new Set(porTurno ? [1, 4] : [1]) }
}

/** O texto da versão, para o rodapé e a planilha. */
function rotuloDaVersao(mapa: m.MapaDoSemestre) {
  return mapa.ultimaVersao ? `versão ${mapa.ultimaVersao.numero}` : "sem versão divulgada"
}

function subtitulo({ mapa, filtro }: documentos.MapaParaExportar) {
  return [filtro || "Mapa completo", `situação em ${emBr(mapa.data)}`].join(" · ")
}

/** O nome do arquivo: `mapa_salas_2026.1_bloco_de_quimica_noite.pdf`. */
export function nomeDoMapa(dados: documentos.MapaParaExportar, formato: documentos.FormatoDoMapa) {
  return nomeDoArquivo(["mapa_salas", dados.mapa.semestre.codigo, dados.filtro], formato)
}

const ESTILO_DO_MAPA = `
  thead th { font-size: 10px; letter-spacing: .03em; border-bottom-width: 1.5px; }
  tr.grupo th { background: #e6e6e6; font-size: 10.5px; letter-spacing: .04em; text-transform: uppercase; }
  td:first-child { white-space: nowrap; font-weight: bold; }
  h2 { font-size: 12px; margin: 14px 0 6px; }
  ul.sem-sala { margin: 0; padding-left: 18px; columns: 3; }
`

/** O HTML do mapa, para a prévia e para o PDF (paisagem, como o documento do D.A.A). */
export function htmlDoMapa(dados: documentos.MapaParaExportar): string {
  const { mapa } = dados
  const tabela = tabelaDoMapa(mapa)
  const largura = tabela.colunas.length
  const corpo = tabela.grupos.map(
    (g) => html`<tr class="grupo"><th colspan="${largura}">${g.bloco} · ${g.andar}</th></tr>
${g.linhas.map((linha) => html`<tr>${linha.map((celula, i) => html`<td${tabela.numericas.has(i) ? html` class="num"` : null}>${celula}</td>`)}</tr>`)}`,
  )
  const semSala = mapa.turmasSemSala.length
    ? html`<h2>Turmas sem sala de referência</h2>
<ul class="sem-sala">${mapa.turmasSemSala.map((t) => html`<li>${t.nome} · ${t.curso.sigla} · ${t.turno.nome}</li>`)}</ul>`
    : null

  return pagina({
    titulo: `Mapa de salas ${mapa.semestre.codigo}`,
    orientacao: "paisagem",
    estilo: ESTILO_DO_MAPA,
    corpo: html`${cabecalho(mapa.titulo, subtitulo(dados))}
${
  tabela.grupos.length
    ? html`<table>
<thead><tr>${tabela.colunas.map((c, i) => html`<th${tabela.numericas.has(i) ? html` class="num"` : null}>${c}</th>`)}</tr></thead>
<tbody>
${corpo}
</tbody>
</table>`
    : html`<p class="vazio">Nenhuma sala com os filtros escolhidos.</p>`
}
${semSala}
${rodape(`Mapa de salas, ${rotuloDaVersao(mapa)} · gerado em ${emBr(dados.geradoEm)}`)}`,
  })
}

/** As linhas da planilha: o bloco e o andar entram como as primeiras colunas, para filtrar. */
function linhasDaPlanilha(tabela: TabelaDoMapa) {
  return {
    colunas: ["Bloco", "Andar", ...tabela.colunas],
    linhas: tabela.grupos.flatMap((g) => g.linhas.map((linha) => [g.bloco, g.andar, ...linha])),
  }
}

/** O mapa em XLSX: o título, o filtro, a tabela com o cabeçalho fixo e as turmas sem sala. */
export async function mapaEmXlsx(dados: documentos.MapaParaExportar): Promise<Buffer> {
  const { mapa } = dados
  const { colunas, linhas } = linhasDaPlanilha(tabelaDoMapa(mapa))
  const livro = new ExcelJS.Workbook()
  livro.creator = "Sistema de Salas · D.A.A"
  livro.created = new Date(`${dados.geradoEm}T12:00:00Z`)

  const folha = livro.addWorksheet("Mapa", { views: [{ state: "frozen", ySplit: 4 }] })
  folha.addRow([mapa.titulo]).font = { bold: true, size: 13 }
  folha.addRow([`${subtitulo(dados)} · ${rotuloDaVersao(mapa)} · gerado em ${emBr(dados.geradoEm)}`])
  folha.addRow([])
  const titulos = folha.addRow(colunas)
  titulos.font = { bold: true }
  titulos.eachCell((celula) => {
    celula.border = { bottom: { style: "thin" } }
  })
  for (const linha of linhas) {
    // Cadeiras e alunos vão como número, para a planilha somar; "?" é sem capacidade (RF006).
    folha.addRow(linha.map((valor, i) => ((colunas[i] === "Cadeiras" || colunas[i] === "Alunos considerados") && /^\d+$/.test(valor) ? Number(valor) : valor)))
  }
  folha.columns.forEach((coluna, i) => {
    const maior = Math.max(colunas[i].length, ...linhas.map((l) => l[i]?.length ?? 0))
    coluna.width = Math.min(Math.max(maior + 2, 8), 60)
  })
  if (linhas.length) folha.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: colunas.length } }

  if (mapa.turmasSemSala.length) {
    const semSala = livro.addWorksheet("Turmas sem sala")
    semSala.addRow(["Turma", "Curso", "Turno"]).font = { bold: true }
    for (const t of mapa.turmasSemSala) semSala.addRow([t.nome, t.curso.nome, t.turno.nome])
    semSala.columns = [{ width: 28 }, { width: 40 }, { width: 12 }]
  }
  return Buffer.from(await livro.xlsx.writeBuffer())
}

/**
 * Célula do CSV: entre aspas quando tem o separador, aspas ou quebra de linha.
 * O texto que começa como fórmula (`=`, `+`, `-`, `@`, tabulação) ganha um
 * apóstrofo, para a planilha não executar o que alguém digitou num uso fixo
 * (injeção de fórmula, CWE-1236).
 */
function celulaDoCsv(valor: string) {
  const seguro = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor
  return /[;"\r\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro
}

/**
 * O mapa em CSV UTF-8 (RNF009), separado por ponto e vírgula, que é o que o
 * Excel em português espera. O BOM no início faz o Excel ler os acentos.
 */
export function mapaEmCsv(dados: documentos.MapaParaExportar): Buffer {
  const { colunas, linhas } = linhasDaPlanilha(tabelaDoMapa(dados.mapa))
  // As turmas sem sala vão depois de uma linha vazia, com os próprios títulos, como a aba do XLSX.
  const semSala = dados.mapa.turmasSemSala.length
    ? [[], ["Turma sem sala", "Curso", "Turno"], ...dados.mapa.turmasSemSala.map((t) => [t.nome, t.curso.nome, t.turno.nome])]
    : []
  const texto = [colunas, ...linhas, ...semSala].map((linha) => linha.map(celulaDoCsv).join(";")).join("\r\n")
  return Buffer.from(`﻿${texto}\r\n`, "utf8")
}
