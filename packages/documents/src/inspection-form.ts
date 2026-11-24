/**
 * O formulário de vistoria para impressão (UC26; RF016): por bloco, com as
 * salas por andar, os itens do catálogo e, entre parênteses, os valores da
 * última vistoria concluída de cada sala. Sai em preto e branco, para
 * preencher à mão.
 */
import type { documentos } from "@aloca/contracts"

import { emBr, nomeDoArquivo, rotuloDoAndar } from "./common"
import { html } from "./html"
import { cabecalho, pagina, rodape } from "./page"

const ESTILO_DO_FORMULARIO = `
  .preencher { display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 10.5px; }
  .instrucao { margin: 0 0 8px; font-size: 10px; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; margin: 12px 0 4px; }
  table.sala { margin-bottom: 8px; break-inside: avoid; }
  table.sala th { font-size: 9.5px; }
  table.sala th:first-child { width: 36%; font-size: 11px; }
  table.sala td { height: 6.5mm; }
  table.sala td:first-child { font-size: 10px; }
  .anterior { font-size: 9px; }
`

function anteriorDe(valor: documentos.ValorAnterior | null) {
  if (!valor) return "não tinha"
  return valor.comProblema ? `${valor.totalPresente}, com problema ${valor.comProblema}` : String(valor.totalPresente)
}

function salaEmHtml(sala: documentos.SalaDoFormulario) {
  const vistoria = sala.vistoriaAnterior
    ? `vistoria anterior: ${sala.vistoriaAnterior.semestre}${sala.vistoriaAnterior.data ? `, ${emBr(sala.vistoriaAnterior.data)}` : ""}`
    : "sem vistoria anterior"
  const linha = (nome: string, anterior: string) =>
    html`<tr><td>${nome} <span class="anterior">(${anterior})</span></td><td></td><td></td><td></td><td></td></tr>`
  return html`<table class="sala">
<thead><tr><th>${sala.codigo}${sala.tipo === "laboratorio" ? " · laboratório" : ""}<br><span class="anterior">${vistoria}</span></th><th>Total presente</th><th>Com problema</th><th>Não verificado</th><th>Problema encontrado</th></tr></thead>
<tbody>
${linha("Cadeiras", sala.cadeiras ? anteriorDe(sala.cadeiras) : sala.vistoriaAnterior ? "não contadas" : "sem registro")}
${sala.itens.map((item) => linha(item.nome, sala.vistoriaAnterior ? anteriorDe(item.anterior) : "sem registro"))}
</tbody>
</table>`
}

/** O HTML do formulário de um bloco (retrato). */
export function htmlDoFormulario(f: documentos.FormularioImpresso): string {
  return pagina({
    titulo: `Formulário de vistoria ${f.bloco.sigla} ${f.semestre}`,
    orientacao: "retrato",
    estilo: ESTILO_DO_FORMULARIO,
    corpo: html`${cabecalho(`Formulário de vistoria · ${f.bloco.nome}`, `Semestre ${f.semestre}`)}
<div class="preencher"><span>Responsável: ________________________________</span><span>Data: ____/____/______</span></div>
<p class="instrucao">Para cada item, anote o total presente, as unidades com problema e as não verificadas. Entre parênteses, o valor da vistoria anterior.</p>
${f.andares.map((a) => html`<h2>${rotuloDoAndar(a.andar)}</h2>${a.salas.map(salaEmHtml)}`)}
${rodape(`Formulário de vistoria do ${f.bloco.sigla}, ${f.semestre} · gerado em ${emBr(f.geradoEm)}`)}`,
  })
}

/** `formulario_vistoria_bpri_2026.2.pdf`. */
export function nomeDoFormulario(f: { bloco: { sigla: string }; semestre: string }) {
  return nomeDoArquivo(["formulario_vistoria", f.bloco.sigla, f.semestre], "pdf")
}
