/**
 * Os documentos sem banco: o escape do HTML, a tabela e as planilhas do mapa,
 * a grade das placas, o formulário de vistoria e o cliente do Gotenberg.
 */
import type { documentos, mapa as m } from "@aloca/contracts"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  FalhaNoPdf,
  gotenberg,
  html,
  htmlDasPlacas,
  htmlDoFormulario,
  htmlDoMapa,
  mapaEmCsv,
  nomeDasPlacas,
  nomeDoArquivo,
  rotuloDoAndar,
  tabelaDoMapa,
} from "../src"

describe("html", () => {
  it("escapes every value, keeps the pieces already built and drops the empty ones", () => {
    const nome = `<b onclick="x">Sala & 'cia'</b>`
    const trecho = html`<p title="${nome}">${nome}${null}${false}${undefined}${[html`<i>${1}</i>`, "<"]}</p>`
    expect(trecho.texto).toBe(
      `<p title="&lt;b onclick=&quot;x&quot;&gt;Sala &amp; &#39;cia&#39;&lt;/b&gt;">&lt;b onclick=&quot;x&quot;&gt;Sala &amp; &#39;cia&#39;&lt;/b&gt;<i>1</i>&lt;</p>`,
    )
  })
})

describe("nomes e rótulos", () => {
  it("names files without accents and labels the floors", () => {
    expect(nomeDoArquivo(["mapa_salas", "2026.1", "Bloco de Química · Noite"], "pdf")).toBe("mapa_salas_2026.1_bloco_de_quimica_noite.pdf")
    expect(nomeDasPlacas({ semestre: "2026.1", sala: "BPRI-1-03" })).toBe("placa_bpri-1-03_2026.1.pdf")
    expect(nomeDasPlacas({ semestre: "2026.1", bloco: "BPRI" })).toBe("placas_2026.1_bpri.pdf")
    expect(rotuloDoAndar(0)).toBe("Térreo")
    expect(rotuloDoAndar(2)).toBe("2º andar")
  })
})

const curso = { id: 1, sigla: "LET", nome: "Letras" }

function celula(turno: { id: number; nome: string }, conteudo: string, mais: Partial<m.CelulaDoMapa> = {}): m.CelulaDoMapa {
  return { turno, tipo: "livre", conteudo, turmas: [], usoFixo: null, destinacao: null, mudou: false, ...mais }
}

const MANHA = { id: 1, nome: "Manhã" }
const NOITE = { id: 3, nome: "Noite" }

function mapaDeExemplo(turnos = [MANHA, NOITE]): m.MapaDoSemestre {
  const turma = { id: 7, nome: "3º P; de \"Letras\"", curso, quantidadeConsiderada: 50, acimaDaCapacidade: true }
  const linha = (codigo: string, capacidade: number | null, celulas: m.CelulaDoMapa[]): m.LinhaDoMapa => ({
    sala: { id: codigo.length, codigo, tipo: "convencional", capacidade },
    celulas,
  })
  return {
    semestre: { id: 1, codigo: "2026.1", situacao: "de_trabalho" },
    titulo: "SALAS - TURMAS - 2026.1/2026.2",
    data: "2026-07-10",
    turnos,
    blocos: [
      {
        bloco: { id: 1, sigla: "BPRI", nome: "Bloco Principal" },
        andares: [
          { andar: 0, linhas: [linha("BPRI-T-05", null, turnos.map((t) => celula(t, "livre")))] },
          {
            andar: 1,
            linhas: [
              linha(
                "BPRI-1-04",
                40,
                turnos.map((t) => (t.id === 3 ? celula(t, turma.nome, { tipo: "turma", turmas: [turma] }) : celula(t, "Coral", { tipo: "uso_fixo" }))),
              ),
            ],
          },
        ],
      },
    ],
    turmasSemSala: [{ id: 9, nome: "911C", curso, turno: MANHA }],
    situacao: "sem_versao",
    ultimaVersao: null,
    mudancasDesdeADivulgacao: null,
  }
}

describe("mapa", () => {
  it("groups the rows by block and floor, with one column per shift", () => {
    const tabela = tabelaDoMapa(mapaDeExemplo())
    expect(tabela.colunas).toEqual(["Sala", "Cadeiras", "Manhã", "Noite"])
    expect(tabela.grupos.map((g) => `${g.bloco} · ${g.andar}`)).toEqual(["Bloco Principal · Térreo", "Bloco Principal · 1º andar"])
    expect(tabela.grupos[0].linhas[0]).toEqual(["BPRI-T-05", "?", "livre", "livre"])
  })

  it("with one shift, shows the class, the course, the students and the note", () => {
    const tabela = tabelaDoMapa(mapaDeExemplo([NOITE]))
    expect(tabela.colunas).toEqual(["Sala", "Cadeiras", "Turma", "Curso", "Alunos considerados", "Observação"])
    expect(tabela.grupos[1].linhas[0]).toEqual(["BPRI-1-04", "40", "3º P; de \"Letras\"", "Letras", "50", "Acima da capacidade"])
  })

  it("writes CSV with BOM, semicolons and quotes where needed, and the classes without a room at the end (RNF009)", () => {
    const texto = mapaEmCsv({ mapa: mapaDeExemplo(), filtro: "", geradoEm: "2026-11-22" }).toString("utf8")
    expect(texto).toBe(
      "﻿Bloco;Andar;Sala;Cadeiras;Manhã;Noite\r\n" +
        "Bloco Principal;Térreo;BPRI-T-05;?;livre;livre\r\n" +
        'Bloco Principal;1º andar;BPRI-1-04;40;Coral;"3º P; de ""Letras"""\r\n' +
        "\r\n" +
        "Turma sem sala;Curso;Turno\r\n" +
        "911C;Letras;Manhã\r\n",
    )
  })

  it("neutralizes text that a spreadsheet would run as a formula (CWE-1236)", () => {
    const mapa = mapaDeExemplo()
    mapa.blocos[0].andares[1].linhas[0].celulas[0].conteudo = '=HYPERLINK("http://x";"y")'
    mapa.blocos[0].andares[0].linhas[0].celulas[0].conteudo = "@SUM(1)"
    const linhas = mapaEmCsv({ mapa, filtro: "", geradoEm: "2026-11-22" }).toString("utf8").split("\r\n")
    expect(linhas[1]).toBe("Bloco Principal;Térreo;BPRI-T-05;?;'@SUM(1);livre")
    expect(linhas[2]).toContain(`;"'=HYPERLINK(""http://x"";""y"")";`)
  })

  it("puts the header, the filter, the classes without a room and the version in the HTML", () => {
    const documento = htmlDoMapa({ mapa: mapaDeExemplo(), filtro: "Bloco Principal", geradoEm: "2026-11-22" })
    expect(documento).toMatch(/^<!doctype html>/)
    expect(documento).toContain("Instituto Federal de Alagoas · Campus Maceió")
    expect(documento).toContain("<b>SALAS - TURMAS - 2026.1/2026.2</b><span>Bloco Principal · situação em 10/07/2026</span>")
    expect(documento).toContain("<li>911C · LET · Manhã</li>")
    expect(documento).toContain("Mapa de salas, sem versão divulgada · gerado em 22/11/2026")
  })
})

function placaDeExemplo(): documentos.Placa {
  const quimica: documentos.UsoNaPlaca = { tipo: "aula", disciplina: "Química", docentes: ["Ana", "Bruno"], turma: "921C" }
  const fisica: documentos.UsoNaPlaca = { tipo: "aula", disciplina: "Física", docentes: [], turma: "921C" }
  return {
    sala: { codigo: "BPRI-1-03", bloco: "Bloco Principal", andar: 1, tipo: "laboratorio", capacidade: null },
    semestre: "2026.1",
    dias: [1, 2],
    turnos: [
      { nome: "Manhã", faixas: [{ ordem: 1, inicio: "07:00", fim: "07:50", usos: [[{ tipo: "uso_fixo", atividade: "Coral" }], []] }] },
      {
        nome: "Tarde",
        faixas: [
          { ordem: 1, inicio: "13:00", fim: "13:50", usos: [[quimica], [fisica]] },
          { ordem: 2, inicio: "13:50", fim: "14:40", usos: [[quimica], []] },
          { ordem: 3, inicio: "14:40", fim: "15:30", usos: [[fisica], [fisica]] },
        ],
      },
    ],
  }
}

describe("placas", () => {
  it("merges the same class in consecutive slots of a day and marks the break between shifts", () => {
    const documento = htmlDasPlacas({ placas: [placaDeExemplo(), placaDeExemplo()], versaoDoMapa: 3, geradasEm: "2026-11-22" })
    expect(documento.match(/<section class="placa">/g)).toHaveLength(2)
    expect(documento).toContain("<h1>BPRI-1-03</h1><p>Bloco Principal · 1º andar · Laboratório · capacidade não informada</p>")
    expect(documento).toContain("<th>Segunda</th><th>Terça</th>")
    expect(documento).toContain(`<td rowspan="2"><div class="uso"><b>Química</b><span>Ana, Bruno</span><small>921C</small></div></td>`)
    // A Física da terça na 1ª e na 3ª aula não se juntam: há uma faixa livre no meio.
    expect(documento.match(/<b>Física<\/b>/g)).toHaveLength(6)
    expect(documento).toContain("Intervalo entre turnos · 07:50 às 13:00")
    expect(documento).toContain('<th class="turno" rowspan="3"><span>Tarde</span></th>')
    expect(documento).toContain("Gerada em 22/11/2026 · mapa de salas, versão 3")
  })

  it("fits each sign on one page with a script that shrinks the grid, never hiding text (RF066)", () => {
    const documento = htmlDasPlacas({ placas: [placaDeExemplo()], versaoDoMapa: null, geradasEm: "2026-11-22" })
    expect(documento).toContain(".placa { break-after: page; display: flex; flex-direction: column; height: 270mm; }")
    expect(documento).toMatch(/<script>[^]*grade\.style\.zoom[^]*<\/script>\n<\/body>/)
    expect(documento).not.toContain("overflow")
  })

  it("RF068: the free slot says why the room's class is not there, lab apart from Physical Education", () => {
    const placa = placaDeExemplo()
    const lab = { rotulo: "Turma em laboratório", detalhe: "921C · Banco de Dados" }
    const tarde = placa.turnos[1].faixas
    tarde[1].livres = [null, lab]
    tarde[2].livres = [null, null]
    placa.turnos[0].faixas[0].livres = [null, { rotulo: "Educação Física", detalhe: "921C · fora da sala" }]
    // A 3ª aula da terça tem Física: o laboratório da 2ª não se junta com ela.
    const documento = htmlDasPlacas({ placas: [placa], versaoDoMapa: null, geradasEm: "2026-11-22" })
    expect(documento).toContain('<td><div class="uso livre"><b>Turma em laboratório</b><small>921C · Banco de Dados</small></div></td>')
    expect(documento).toContain('<td><div class="uso livre"><b>Educação Física</b><small>921C · fora da sala</small></div></td>')
    expect(documento).toContain(".uso.livre b, .uso.livre small { font-weight: normal; font-style: italic; }")

    tarde[2].usos[1] = []
    tarde[2].livres = [null, lab]
    expect(htmlDasPlacas({ placas: [placa], versaoDoMapa: null, geradasEm: "2026-11-22" })).toContain(
      '<td rowspan="2"><div class="uso livre"><b>Turma em laboratório</b>',
    )
  })
})

describe("formulário de vistoria", () => {
  it("shows the previous values in parentheses, and what the room did not have", () => {
    const formulario: documentos.FormularioImpresso = {
      bloco: { sigla: "BQUI", nome: "Bloco de Química" },
      semestre: "2026.2",
      itens: ["Ventilador", "Quadro"],
      andares: [
        {
          andar: 1,
          salas: [
            {
              codigo: "BQUI-1-08",
              tipo: "laboratorio",
              vistoriaAnterior: { semestre: "2026.1", data: "2026-02-10" },
              cadeiras: { totalPresente: 40, comProblema: 2 },
              itens: [
                { nome: "Ventilador", anterior: { totalPresente: 4, comProblema: 0 } },
                { nome: "Quadro", anterior: null },
              ],
            },
            { codigo: "BQUI-1-13", tipo: "convencional", vistoriaAnterior: null, cadeiras: null, itens: [{ nome: "Ventilador", anterior: null }, { nome: "Quadro", anterior: null }] },
          ],
        },
      ],
      geradoEm: "2026-11-22",
    }
    const documento = htmlDoFormulario(formulario)
    expect(documento).toContain("<h2>1º andar</h2>")
    expect(documento).toContain("BQUI-1-08 · laboratório")
    expect(documento).toContain("vistoria anterior: 2026.1, 10/02/2026")
    expect(documento).toContain('Cadeiras <span class="anterior">(40, com problema 2)</span>')
    expect(documento).toContain('Ventilador <span class="anterior">(4)</span>')
    expect(documento).toContain('Quadro <span class="anterior">(não tinha)</span>')
    expect(documento).toContain("sem vistoria anterior")
    expect(documento).toContain('Cadeiras <span class="anterior">(sem registro)</span>')
  })
})

describe("cliente do Gotenberg (A6)", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("posts the HTML as index.html, with the page size from the CSS, and returns the PDF", async () => {
    const fetch = vi.fn(async () => new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), { status: 200 }))
    vi.stubGlobal("fetch", fetch)
    const pdf = await gotenberg({ url: "http://gotenberg:3000/" })("<!doctype html><p>oi</p>")
    expect(pdf.toString("latin1")).toBe("%PDF")
    const [url, pedido] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe("http://gotenberg:3000/forms/chromium/convert/html")
    const formulario = pedido.body as FormData
    expect(formulario.get("preferCssPageSize")).toBe("true")
    const arquivo = formulario.get("files") as File
    expect(arquivo.name).toBe("index.html")
    expect(await arquivo.text()).toBe("<!doctype html><p>oi</p>")
  })

  it("fails with a message for the screen when Gotenberg is down or refuses", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("erro", { status: 503 })))
    await expect(gotenberg({ url: "http://gotenberg:3000" })("<p></p>")).rejects.toBeInstanceOf(FalhaNoPdf)
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed")
      }),
    )
    await expect(gotenberg({ url: "http://gotenberg:3000" })("<p></p>")).rejects.toThrow("O gerador de PDF não respondeu")
  })

  it("fails the same way when the PDF is cut in the middle of the transfer", async () => {
    const corpo = new ReadableStream({
      start(controle) {
        controle.enqueue(new Uint8Array([0x25, 0x50]))
        controle.error(new Error("conexão cortada"))
      },
    })
    vi.stubGlobal("fetch", vi.fn(async () => new Response(corpo, { status: 200 })))
    const erro = await gotenberg({ url: "http://gotenberg:3000" })("<p></p>").catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(FalhaNoPdf)
    expect((erro as FalhaNoPdf).cause).toBeInstanceOf(Error)
  })
})
