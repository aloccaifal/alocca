/**
 * A página dos documentos: o HTML inteiro, com o tamanho do papel, o
 * cabeçalho institucional e o estilo em preto e branco (RF066, RNF006).
 *
 * O mesmo HTML serve para a prévia na tela (num `iframe`) e para o PDF, que o
 * Gotenberg gera com o tamanho de página do CSS (A6).
 */
import { type Conteudo, html, Html } from "./html"

export type Orientacao = "retrato" | "paisagem"

/** Margem do papel, a mesma em volta da página. */
const MARGEM = "12mm"

const ESTILO_BASE = `
  * { box-sizing: border-box; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; padding: 0 .5mm; color: #000; background: #fff; font-family: "Liberation Sans", Arial, Helvetica, sans-serif; font-size: 11px; line-height: 1.3; }
  .instituicao { text-align: center; font-size: 10px; letter-spacing: .08em; text-transform: uppercase; border-bottom: 2px solid #000; padding-bottom: 6px; }
  .titulo-doc { text-align: center; margin: 10px 0 12px; }
  .titulo-doc b { display: block; font-size: 15px; letter-spacing: .05em; }
  .titulo-doc span { display: block; font-size: 10.5px; letter-spacing: .06em; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #000; padding: 4px 6px; text-align: left; vertical-align: top; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  .num { text-align: right; }
  .rodape { display: flex; justify-content: space-between; gap: 12px; margin-top: 8px; border-top: 1px solid #000; padding-top: 4px; font-size: 9.5px; }
  .vazio { font-style: italic; }
`

/** O cabeçalho institucional dos documentos do D.A.A. */
export function cabecalho(titulo: string, subtitulo?: string | null): Html {
  return html`<header class="instituicao">Instituto Federal de Alagoas · Campus Maceió<br>Departamento de Apoio Acadêmico</header>
<div class="titulo-doc"><b>${titulo}</b>${subtitulo ? html`<span>${subtitulo}</span>` : null}</div>`
}

/** O rodapé: à esquerda, o que o documento é; à direita, quem o gerou. */
export function rodape(esquerda: string): Html {
  return html`<footer class="rodape"><span>${esquerda}</span><span>Sistema de Salas · D.A.A</span></footer>`
}

/** O documento HTML inteiro, pronto para a prévia e para o PDF. */
export function pagina(opcoes: { titulo: string; orientacao: Orientacao; estilo?: string; script?: string; corpo: Conteudo }): string {
  const tamanho = opcoes.orientacao === "paisagem" ? "A4 landscape" : "A4 portrait"
  // O CSS e o script são do próprio pacote, não de quem usa o sistema: entram sem escape.
  const estilo = `@page { size: ${tamanho}; margin: ${MARGEM}; }${ESTILO_BASE}${opcoes.estilo ?? ""}`
  return html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>${opcoes.titulo}</title>
<style>${new Html(estilo)}</style>
</head>
<body>
${opcoes.corpo}
${opcoes.script ? html`<script>${new Html(opcoes.script)}</script>` : null}
</body>
</html>`.texto
}

