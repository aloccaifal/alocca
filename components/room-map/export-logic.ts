import { csvCell } from "../import/spreadsheet"
import { alunosDaCelula, cursosDaCelula, type LinhaDaTabela, observacaoDaCelula, textoDaCelula } from "./map-view"

export type FormatoExporte = "pdf" | "csv"
export type EscopoExporte = "completo" | "filtro"
/** O que filtra o mapa, pelo nome (para o nome do arquivo e o texto do escopo). */
export type FiltrosMapa = { bloco?: string; curso?: string; turno?: string }

export type Tabela = { colunas: string[]; linhas: string[][] }

const semAcento = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

const parte = (texto: string) =>
  semAcento(texto)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")

const cadeirasDe = (linha: LinhaDaTabela) => (linha.sala.capacidade === null ? "?" : String(linha.sala.capacidade))

export function nomeDoArquivo({
  formato,
  escopo,
  filtros,
  semestre,
}: {
  formato: FormatoExporte
  escopo: EscopoExporte
  filtros: FiltrosMapa
  /** O código do semestre, como "2026.1". */
  semestre: string
}): string {
  const partes = [`mapa_salas_${semestre}`]
  if (escopo === "filtro") {
    for (const valor of [filtros.bloco, filtros.curso, filtros.turno]) {
      if (valor) partes.push(parte(valor))
    }
  }
  return `${partes.join("_")}.${formato}`
}

/**
 * A tabela do documento: uma coluna por turno, ou, com um turno só (`porTurno`), as colunas da turma,
 * do curso, dos alunos e da observação. O texto das células é o do serviço.
 */
export function tabelaDoMapa({
  linhas,
  turnos,
  porTurno,
}: {
  linhas: LinhaDaTabela[]
  turnos: { id: number; nome: string }[]
  porTurno: boolean
}): Tabela {
  if (porTurno) {
    return {
      colunas: ["Sala", "Cadeiras", "Turma", "Curso", "Alunos considerados", "Observação"],
      linhas: linhas.map((linha) => {
        const celula = linha.celulas[0]
        const alunos = celula ? alunosDaCelula(celula) : null
        return [
          linha.sala.codigo,
          cadeirasDe(linha),
          celula ? textoDaCelula(celula) : "",
          celula ? cursosDaCelula(celula).join(", ") : "",
          alunos === null ? "" : String(alunos),
          celula ? observacaoDaCelula(celula) : "",
        ]
      }),
    }
  }

  return {
    colunas: ["Sala", "Cadeiras", ...turnos.map((t) => t.nome)],
    linhas: linhas.map((linha) => [linha.sala.codigo, cadeirasDe(linha), ...linha.celulas.map((c) => textoDaCelula(c))]),
  }
}

export function csvDoMapa(tabela: Tabela): string {
  return [tabela.colunas, ...tabela.linhas]
    .map((linha) => linha.map(csvCell).join(","))
    .join("\n")
}

const escapa = (texto: string) =>
  texto.replace(/[&<>]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"))

export function htmlDoDocumento({
  titulo,
  escopo,
  versao,
  geradaEm,
  tabela,
}: {
  titulo: string
  escopo: string
  /** O número da versão divulgada; `null` sem versão. */
  versao: number | null
  geradaEm: string
  tabela: Tabela
}): string {
  const rotuloVersao = versao === null ? "Sem versão divulgada" : `Versão ${versao}`
  const cabecalho = tabela.colunas
    .map((c) => `<th>${escapa(c)}</th>`)
    .join("")
  const corpo = tabela.linhas
    .map(
      (linha) =>
        `<tr>${linha
          .map((celula, i) => `<td${i === 1 ? ' class="num"' : ""}>${escapa(celula)}</td>`)
          .join("")}</tr>`,
    )
    .join("\n")

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>${escapa(titulo)} · ${rotuloVersao}</title>
<style>
  @page { size: A4 landscape; margin: 14mm; }
  body { font-family: "Open Sans", system-ui, sans-serif; color: #000; background: #fff; margin: 0; padding: 22px 26px 14px; }
  .instituicao { text-align: center; font-size: 11px; letter-spacing: .08em; border-bottom: 2px solid #000; padding-bottom: 8px; }
  .titulo-doc { text-align: center; margin: 12px 0 16px; }
  .titulo-doc b { display: block; font-size: 16px; letter-spacing: .06em; }
  .titulo-doc span { font-size: 11px; letter-spacing: .08em; }
  table { width: 100%; border-collapse: collapse; border: 1.5px solid #000; font-size: 12px; }
  th, td { border: 1px solid #000; padding: 5px 7px; text-align: left; vertical-align: top; }
  thead th { border-bottom-width: 1.5px; font-size: 11px; letter-spacing: .04em; }
  td.num { text-align: right; }
  .rodape { display: flex; justify-content: space-between; gap: 12px; margin-top: 10px; border-top: 1px solid #000; padding-top: 6px; font-size: 10.5px; }
</style>
</head>
<body>
<header class="instituicao">INSTITUTO FEDERAL DE ALAGOAS · CAMPUS MACEIÓ<br>Departamento de Apoio Acadêmico</header>
<div class="titulo-doc"><b>${escapa(titulo).toUpperCase()}</b>${escopo ? `<span>${escapa(escopo)}</span>` : ""}</div>
<table>
<thead><tr>${cabecalho}</tr></thead>
<tbody>
${corpo}
</tbody>
</table>
<footer class="rodape"><span>${rotuloVersao} · gerada em ${escapa(geradaEm)}</span><span>Sistema de Salas · D.A.A</span></footer>
</body>
</html>`
}

export function baixarCsv(nome: string, conteudo: string) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([conteudo], { type: "text/csv;charset=utf-8" }))
  link.download = nome
  link.click()
  URL.revokeObjectURL(link.href)
}

/**
 * Abre a janela de impressão. O navegador só deixa abrir logo depois de um clique: quem precisa
 * esperar dados antes de imprimir abre a janela primeiro e a preenche depois (`imprimirNaJanela`).
 * `null` quando o navegador bloqueou.
 */
export function abrirJanelaDeImpressao(): Window | null {
  return window.open("", "_blank", "width=1100,height=800")
}

export function imprimirNaJanela(janela: Window, html: string) {
  janela.document.open()
  janela.document.write(html)
  janela.document.close()
  janela.focus()
  janela.print()
  janela.addEventListener("afterprint", () => janela.close())
}
