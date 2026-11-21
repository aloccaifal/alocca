import { readFile } from "node:fs/promises"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { PaginaLida } from "./modelo"
import { caminhoFixture, fixtureDisponivel } from "./fixtures/caminho"
import { ExtracaoCancelada, analisarPagina, extrairDocumento } from "./extrator"

const tem = fixtureDisponivel()
if (!tem) console.warn("sem fixtures/horario-recorte.pdf — veja fixtures/gerar.md")

const PAGINAS = [1, 2, 3, 4, 5, 6]
const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"]
const TURNOS = ["Manhã", "Tarde", "Noite"]

let resultado: Record<number, PaginaLida> = {}

beforeAll(async () => {
  if (!tem) return
  const doc = await getDocument({
    data: new Uint8Array(await readFile(caminhoFixture())),
    isEvalSupported: false,
  }).promise
  for (const n of PAGINAS) {
    const page = await doc.getPage(n)
    resultado[n] = await analisarPagina(page)
    page.cleanup()
  }
  await doc.destroy()
})

afterAll(() => {
  resultado = {}
})

const faixasDe = (pagina: number) => resultado[pagina].blocos.flatMap((b) => b.faixas)
const blocoDe = (pagina: number, dia: string, inicio: string) =>
  resultado[pagina].blocos.find((b) => b.dia === dia && b.faixas.some((f) => f.inicio === inicio))

describe.skipIf(!tem)("extrator: estrutura da grade", () => {
  it("lê o título da página e os 20 blocos da grade cheia", () => {
    expect(resultado[2].titulo).toBe("EDIFICAÇÕES - 211C")
    expect(resultado[2].blocos).toHaveLength(20)
    expect(resultado[2].pendencias).toEqual([])
  })

  it("da ordem a cada faixa pelo rotulo da margem, nao pela posicao", () => {
    // No PDF, a 2ª aula da manhã é sempre a que começa às 07:50.
    const segundas = faixasDe(2).filter((f) => f.turno === "Manhã" && f.ordem === 2)
    expect(segundas.length).toBeGreaterThan(0)
    for (const f of segundas) expect(f.inicio).toBe("07:50")
    expect(faixasDe(4).find((f) => f.turno === "Manhã" && f.ordem === 1)?.inicio).toBe("07:00")
  })

  it("uma pagina de turma empilha turnos: manha e tarde na mesma pagina", () => {
    // Medido no documento real: 43 de 163 páginas de turma trazem dois turnos.
    expect(new Set(faixasDe(2).map((f) => f.turno))).toEqual(new Set(["Manhã", "Tarde"]))
  })

  it("so usa os cinco dias e os tres turnos, com faixa entre 1 e 6", () => {
    for (const n of PAGINAS)
      for (const b of resultado[n].blocos) {
        expect(DIAS).toContain(b.dia)
        for (const f of b.faixas) {
          expect(TURNOS).toContain(f.turno)
          expect(f.ordem).toBeGreaterThanOrEqual(1)
          expect(f.ordem).toBeLessThanOrEqual(6)
        }
      }
  })

  it("nunca transforma o separador de turno em faixa", () => {
    for (const f of faixasDe(2)) expect(f.inicio).not.toBe(f.fim)
  })

  it("a noite tem no maximo 4 faixas, como no documento real", () => {
    const ordensNoite = faixasDe(5).filter((f) => f.turno === "Noite").map((f) => f.ordem)
    expect(ordensNoite.length).toBeGreaterThan(0)
    for (const o of ordensNoite) expect(o).toBeLessThanOrEqual(4)
  })

  it("avanca de turno pelos dois separadores antes de numerar a noite", () => {
    // Página só noturna: chegar em Noite/1ª = 18:50 exige ter contado os dois separadores.
    const todas = faixasDe(5)
    expect(new Set(todas.map((f) => f.turno))).toEqual(new Set(["Noite"]))
    expect(todas.find((f) => f.ordem === 1)?.inicio).toBe("18:50")
    expect(todas.find((f) => f.ordem === 4)?.inicio).toBe("21:30")
  })

  it("grade publicada vazia nao e falha: zero blocos e nenhuma pendencia", () => {
    expect(resultado[6].titulo).toBe("LICENCIATURA EM QUÍMICA - 2º Período")
    expect(resultado[6].blocos).toEqual([])
    expect(resultado[6].pendencias).toEqual([])
  })

  it("capa de curso nao tem grade e mantem o titulo", () => {
    expect(resultado[1].titulo).toBe("CURSO DE EDIFICAÇÕES")
    expect(resultado[1].blocos).toEqual([])
  })

  it("capa com texto fora de celula devolve pendencia sem blocos", () => {
    expect(resultado[3].titulo).toBe("CURSO DE QUÍMICA")
    expect(resultado[3].blocos).toEqual([])
    expect(resultado[3].pendencias.length).toBeGreaterThan(0)
  })

  it("devolve o numero da pagina no recorte", () => {
    expect(resultado[3].pagina).toBe(3)
  })
})

describe.skipIf(!tem)("extrator: texto da célula", () => {
  it("duas linhas viram disciplina e docente", () => {
    const bloco = blocoDe(4, "Segunda", "07:00")
    expect(bloco?.disciplina).toBe("MATEMÁTICA")
    expect(bloco?.docentes).toEqual(["INGRID SAMPAIO"])
    expect(bloco?.laboratorio).toBeNull()
    expect(bloco?.revisar).toBe(false)
    expect(bloco?.linhasOriginais).toEqual(["MATEMÁTICA", "INGRID SAMPAIO"])
  })

  it("celula com laboratorio em linha propria sai limpa, com o lab separado", () => {
    const bloco = blocoDe(2, "Segunda", "07:00")
    expect(bloco?.disciplina).toBe("DESENHO ARQUITETÔNICO I")
    expect(bloco?.docentes).toEqual(["SDENISON DE ARAUJO"])
    expect(bloco?.laboratorio).toBe("LAB. DESENHO 1")
    // tres linhas com um vão claro antes do docente: lida sem precisar de revisao
    expect(bloco?.revisar).toBe(false)
  })

  it("linha final de laboratorio nao entra no docente", () => {
    const bloco = blocoDe(5, "Segunda", "20:40")
    expect(bloco?.disciplina).toBe("INFORMÁTICA BÁSICA E APLICADA")
    expect(bloco?.docentes).toEqual(["WALDINIS"])
    expect(bloco?.laboratorio).toBe("LAB. CAD 2")
  })

  it("nome de docente quebrado em duas linhas vira um nome so", () => {
    const docentes = resultado[2].blocos.flatMap((b) => b.docentes)
    expect(docentes).toContain("MARIA REGINA GONÇALVES")
    expect(docentes).not.toContain("GONÇALVES")
  })

  it("nenhum docente sai com barra e nenhuma disciplina e coisa de coordenação", () => {
    for (const n of PAGINAS)
      for (const b of resultado[n].blocos) {
        for (const d of b.docentes) expect(d).not.toContain("/")
        expect(b.disciplina ?? "").not.toMatch(/REUNI[ÃA]O PEDAG|COORDENAD|COORDENA[ÇC][ÃA]O/i)
      }
  })
})

describe.skipIf(!tem)("progresso e cancelamento da extração", () => {
  it("reporta cada página lida com o total e o título da página", async () => {
    const pdf = await readFile(caminhoFixture())
    const vistos: number[] = []
    const titulos: (string | null)[] = []
    await extrairDocumento(new Uint8Array(pdf), "todas", {
      onProgresso: ({ lidas, total, titulo }) => {
        expect(total).toBe(6)
        vistos.push(lidas)
        titulos.push(titulo)
      },
    })
    expect(vistos).toEqual([1, 2, 3, 4, 5, 6])
    expect(titulos.length).toBe(6)
  })

  it("cancelar no meio devolve ExtracaoCancelada", async () => {
    const pdf = await readFile(caminhoFixture())
    const controller = new AbortController()
    let chamada = 0
    await expect(
      extrairDocumento(new Uint8Array(pdf), "todas", {
        sinal: controller.signal,
        onProgresso: () => {
          if (++chamada === 2) controller.abort()
        },
      }),
    ).rejects.toBeInstanceOf(ExtracaoCancelada)
  })

  it("sinal já cancelado antes de começar não lê página nenhuma", async () => {
    const pdf = await readFile(caminhoFixture())
    const cancelado = new AbortController()
    cancelado.abort()
    let lidas = 0
    await expect(
      extrairDocumento(new Uint8Array(pdf), "todas", {
        sinal: cancelado.signal,
        onProgresso: () => lidas++,
      }),
    ).rejects.toBeInstanceOf(ExtracaoCancelada)
    expect(lidas).toBe(0)
  })
})
