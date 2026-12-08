/**
 * As placas das salas (UC43; RF066): a grade semanal da sala organizada como o
 * horário do D.E, em preto e branco, uma placa por página.
 *
 * Cada turno traz as suas faixas; a mesma aula em faixas seguidas do mesmo dia
 * vira um bloco só, como no horário impresso. O uso fixo ocupa o turno inteiro.
 * A faixa livre diz, em itálico, por que a turma da sala não está nela (RF068).
 */
import type { documentos } from "@aloca/contracts"

import { DIA_DA_PLACA, emBr, nomeDoArquivo, rotuloDoAndar } from "./common"
import { html, type Html } from "./html"
import { pagina, rodape } from "./page"

type Placa = documentos.Placa
type Uso = documentos.UsoNaPlaca
type Livre = documentos.LivreNaPlaca

const ESTILO_DAS_PLACAS = `
  .placa { break-after: page; display: flex; flex-direction: column; height: 270mm; }
  .placa:last-child { break-after: auto; }
  .placa-cab { display: flex; align-items: center; justify-content: space-between; gap: 12px; border: 2px solid #000; padding: 8px 12px; }
  .placa-cab .inst { font-size: 10px; letter-spacing: .08em; text-transform: uppercase; }
  .placa-cab h1 { margin: 2px 0; font-size: 30px; letter-spacing: .02em; }
  .placa-cab p { margin: 0; font-size: 11px; }
  .placa-cab .semestre { text-align: right; font-size: 10px; text-transform: uppercase; letter-spacing: .06em; }
  .placa-cab .semestre b { display: block; font-size: 18px; letter-spacing: 0; }
  .grade { margin-top: 8px; table-layout: fixed; }
  .grade th { text-align: center; font-size: 10px; }
  .grade td { height: 9mm; font-size: 9.5px; }
  .grade .turno { padding: 0; }
  .grade .turno span { display: block; writing-mode: vertical-rl; transform: rotate(180deg); margin: auto; font-size: 10px; letter-spacing: .1em; text-transform: uppercase; }
  .grade .hora { font-weight: normal; font-size: 9px; }
  .grade .hora b { display: block; font-size: 10px; }
  .grade .intervalo td { height: auto; text-align: center; font-size: 9px; font-style: italic; padding: 2px; border-left: 0; border-right: 0; }
  .uso + .uso { border-top: 1px dashed #000; margin-top: 2px; padding-top: 2px; }
  .uso b { display: block; }
  .uso small { display: block; font-size: 8.5px; }
  .uso.fixo b { font-style: italic; }
  .uso.livre b, .uso.livre small { font-weight: normal; font-style: italic; }
  .placa .rodape { margin-top: auto; }
`

function descricaoDa(sala: Placa["sala"]) {
  return [
    sala.bloco,
    rotuloDoAndar(sala.andar),
    sala.tipo === "laboratorio" ? "Laboratório" : null,
    sala.capacidade === null ? "capacidade não informada" : `${sala.capacidade} cadeiras`,
  ]
    .filter(Boolean)
    .join(" · ")
}

function usoEmHtml(uso: Uso): Html {
  if (uso.tipo === "uso_fixo") return html`<div class="uso fixo"><b>${uso.atividade}</b><small>Uso fixo do turno</small></div>`
  return html`<div class="uso"><b>${uso.disciplina}</b>${uso.docentes.length ? html`<span>${uso.docentes.join(", ")}</span>` : null}<small>${uso.turma}</small></div>`
}

function livreEmHtml(livre: Livre): Html {
  return html`<div class="uso livre"><b>${livre.rotulo}</b><small>${livre.detalhe}</small></div>`
}

type Turno = Placa["turnos"][number]
type Faixa = Turno["faixas"][number]

/** O que ocupa a célula do dia: os usos ou, sem eles, por que a faixa está livre. `null` é a célula vazia. */
function chaveDa(faixa: Faixa, dia: number): string | null {
  if (faixa.usos[dia].length > 0) return JSON.stringify(faixa.usos[dia])
  const livre = faixa.livres?.[dia]
  return livre ? JSON.stringify(livre) : null
}

function conteudoDa(faixa: Faixa, dia: number) {
  if (faixa.usos[dia].length > 0) return faixa.usos[dia].map(usoEmHtml)
  const livre = faixa.livres?.[dia]
  return livre ? livreEmHtml(livre) : null
}

/** Quantas faixas cada célula ocupa, por faixa e dia; 0 é a célula coberta pela de cima. */
function alturasDo(turno: Turno, dias: number) {
  const faixas = turno.faixas
  const alturas = faixas.map(() => Array<number>(dias).fill(1))
  for (let dia = 0; dia < dias; dia++) {
    let inicio = 0
    for (let i = 1; i <= faixas.length; i++) {
      const chave = i < faixas.length ? chaveDa(faixas[i], dia) : null
      const mesma = chave !== null && chave === chaveDa(faixas[inicio], dia)
      if (mesma) {
        alturas[inicio][dia] += 1
        alturas[i][dia] = 0
      } else inicio = i
    }
  }
  return alturas
}

/**
 * Mantém cada placa numa folha (RF066): a placa tem 270mm de altura, dentro
 * dos 273mm que o A4 imprime sem as margens, e o script reduz a grade, em passos
 * de 5%, até ela caber. Roda no Chromium do Gotenberg e na prévia da tela, que
 * medem o texto de verdade. O texto encolhe, mas nada fica escondido.
 */
const AJUSTE_DAS_PLACAS = `(function () {
  var limite = 270 * 96 / 25.4;
  document.querySelectorAll(".placa").forEach(function (placa) {
    var grade = placa.querySelector(".grade");
    for (var escala = 1; placa.scrollHeight > limite + 1 && escala > 0.3; ) {
      escala = Math.round((escala - 0.05) * 100) / 100;
      grade.style.zoom = String(escala);
    }
  });
})();`

/** As linhas de um turno, com o `rowspan` da mesma ocupação em faixas seguidas do mesmo dia. */
function linhasDoTurno(turno: Turno, dias: number): Html[] {
  const faixas = turno.faixas
  const alturas = alturasDo(turno, dias)
  return faixas.map(
    (faixa, i) => html`<tr>${i === 0 ? html`<th class="turno" rowspan="${faixas.length}"><span>${turno.nome}</span></th>` : null}<th class="hora"><b>${faixa.ordem}ª</b>${faixa.inicio} às ${faixa.fim}</th>${faixa.usos.map((_, dia) =>
      alturas[i][dia] === 0
        ? null
        : html`<td${alturas[i][dia] > 1 ? html` rowspan="${alturas[i][dia]}"` : null}>${conteudoDa(faixa, dia)}</td>`,
    )}</tr>`,
  )
}

function placaEmHtml(placa: Placa, rotuloDoRodape: string): Html {
  const colunas = placa.dias.length + 2
  const turnos = placa.turnos.filter((t) => t.faixas.length > 0)
  const corpo = turnos.map((turno, i) => {
    const anterior = turnos[i - 1]
    const fim = anterior?.faixas.at(-1)?.fim
    const inicio = turno.faixas[0].inicio
    const intervalo = anterior
      ? html`<tr class="intervalo"><td colspan="${colunas}">Intervalo entre turnos${fim && fim < inicio ? ` · ${fim} às ${inicio}` : ""}</td></tr>`
      : null
    return html`${intervalo}${linhasDoTurno(turno, placa.dias.length)}`
  })
  return html`<section class="placa">
<header class="placa-cab"><div><span class="inst">IFAL · Campus Maceió</span><h1>${placa.sala.codigo}</h1><p>${descricaoDa(placa.sala)}</p></div><div class="semestre">Semestre<b>${placa.semestre}</b></div></header>
<table class="grade">
<colgroup><col style="width: 8mm"><col style="width: 21mm">${placa.dias.map(() => html`<col>`)}</colgroup>
<thead><tr><th colspan="2">Horário</th>${placa.dias.map((d) => html`<th>${DIA_DA_PLACA[d]}</th>`)}</tr></thead>
<tbody>${corpo}</tbody>
</table>
${rodape(rotuloDoRodape)}
</section>`
}

/** O HTML das placas, uma por página (retrato, para a porta da sala). */
export function htmlDasPlacas(dados: documentos.PlacasParaImprimir): string {
  const versao = dados.versaoDoMapa === null ? "sem versão divulgada" : `versão ${dados.versaoDoMapa}`
  const rotulo = `Gerada em ${emBr(dados.geradasEm)} · mapa de salas, ${versao}`
  const titulo = dados.placas.length === 1 ? `Placa da ${dados.placas[0].sala.codigo}` : "Placas das salas"
  return pagina({ titulo, orientacao: "retrato", estilo: ESTILO_DAS_PLACAS, script: AJUSTE_DAS_PLACAS, corpo: dados.placas.map((p) => placaEmHtml(p, rotulo)) })
}

/** `placa_bpri-1-03_2026.1.pdf`, ou `placas_2026.1_bpri.pdf` para várias. */
export function nomeDasPlacas(dados: { semestre: string; sala?: string; bloco?: string }) {
  return dados.sala ? nomeDoArquivo(["placa", dados.sala, dados.semestre], "pdf") : nomeDoArquivo(["placas", dados.semestre, dados.bloco], "pdf")
}
