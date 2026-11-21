import { readFile } from "node:fs/promises"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { PaginaLida } from "./modelo"
import { caminhoFixture, fixtureDisponivel } from "./fixtures/caminho"
import { analisarPagina } from "./extrator"

const tem = fixtureDisponivel()
if (!tem) console.warn("sem fixtures/horario-recorte.pdf — veja fixtures/gerar.md")

const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"]
const TURNOS = ["Manhã", "Tarde", "Noite"]

let resultado: Record<number, PaginaLida> = {}

beforeAll(async () => {
  if (!tem) return
  const doc = await getDocument({
    data: new Uint8Array(await readFile(caminhoFixture())),
    isEvalSupported: false,
  }).promise
  for (const n of [1, 2, 3, 4, 5]) {
    const page = await doc.getPage(n)
    resultado[n] = await analisarPagina(page)
    page.cleanup()
  }
  await doc.destroy()
})

afterAll(() => {
  resultado = {}
})

describe.skipIf(!tem)("extrator: estrutura da grade", () => {
  it("lê o título da página e os 11 blocos da grade cheia", () => {
    expect(resultado[1].titulo).toBe("PROEJA EM ARTESANATO - 1º P")
    expect(resultado[1].blocos).toHaveLength(11)
    expect(resultado[1].pendencias).toEqual([])
  })

  it("da ordem e turno a cada faixa, lidos do rotulo da margem", () => {
    // No PDF, 1ª aula da manhã é 07:00-07:50: a aula que começa às 07:50 é a 2ª.
    const bloco = resultado[1].blocos.find(
      (b) => b.dia === "Segunda" && b.faixas[0]?.inicio === "07:50",
    )
    expect(bloco?.faixas).toEqual([
      { ordem: 2, turno: "Manhã", inicio: "07:50", fim: "08:40" },
      { ordem: 3, turno: "Manhã", inicio: "08:40", fim: "09:30" },
    ])
  })

  it("a primeira faixa da manha comeca as 07:00", () => {
    const todas = resultado[1].blocos.flatMap((b) => b.faixas)
    expect(todas.find((f) => f.ordem === 1 && f.turno === "Manhã")?.inicio).toBe("07:00")
  })

  it("le o titulo do curso com acento errado como ele esta no pdf", () => {
    expect(resultado[5].titulo).toBe("SUBSEQUENTE EM ELETROTÉNICA-431C")
    expect(resultado[5].blocos.length).toBe(10)
  })

  it("so usa os cinco dias e os tres turnos, com faixa entre 1 e 6", () => {
    for (const b of resultado[1].blocos) {
      expect(DIAS).toContain(b.dia)
      for (const f of b.faixas) {
        expect(TURNOS).toContain(f.turno)
        expect(f.ordem).toBeGreaterThanOrEqual(1)
        expect(f.ordem).toBeLessThanOrEqual(6)
      }
    }
  })

  it("nunca transforma o separador de turno em faixa", () => {
    const faixas = resultado[1].blocos.flatMap((b) => b.faixas)
    expect(faixas.length).toBeGreaterThan(0)
    for (const f of faixas) expect(f.inicio).not.toBe(f.fim)
  })

  it("a noite tem no maximo 4 faixas, como no documento real", () => {
    const ordensNoite = resultado[5].blocos
      .flatMap((b) => b.faixas)
      .filter((f) => f.turno === "Noite")
      .map((f) => f.ordem)
    expect(ordensNoite.length).toBeGreaterThan(0)
    for (const o of ordensNoite) expect(o).toBeLessThanOrEqual(4)
  })

  it("avanca de turno pelos dois separadores antes de numerar a noite", () => {
    // Página só noturna: chegar em Noite/1ª = 18:50 exige ter contado os dois separadores.
    const todas = resultado[5].blocos.flatMap((b) => b.faixas)
    expect(new Set(todas.map((f) => f.turno))).toEqual(new Set(["Noite"]))
    expect(todas.find((f) => f.ordem === 1)?.inicio).toBe("18:50")
    expect(todas.find((f) => f.ordem === 4)?.inicio).toBe("21:30")
  })

  it("grade publicada vazia nao e falha: zero blocos e nenhuma pendencia", () => {
    expect(resultado[2].titulo).toBe("PROEJA EM ARTESANATO - 2º P")
    expect(resultado[2].blocos).toEqual([])
    expect(resultado[2].pendencias).toEqual([])
  })

  it("capa de curso nao tem grade e mantem o titulo", () => {
    expect(resultado[4].titulo).toBe("CURSO DE DESENVOLVIMENTO DE SISTEMAS")
    expect(resultado[4].blocos).toEqual([])
  })

  it("pagina com texto fora de celula devolve blocos e pendencia", () => {
    expect(resultado[3].blocos).toHaveLength(20)
    expect(resultado[3].pendencias.length).toBeGreaterThan(0)
  })

  it("devolve o numero original da pagina", () => {
    expect(resultado[3].pagina).toBe(3)
  })
})

describe.skipIf(!tem)("extrator: texto da célula", () => {
  it("duas linhas viram disciplina e docente", () => {
    const bloco = resultado[1].blocos.find(
      (b) => b.dia === "Segunda" && b.faixas[0].inicio === "07:50",
    )
    expect(bloco?.disciplina).toBe("ARTESANATO E DESIGN")
    expect(bloco?.docentes).toEqual(["DENISE LAGES"])
    expect(bloco?.laboratorio).toBeNull()
    expect(bloco?.revisar).toBe(false)
    expect(bloco?.linhasOriginais).toEqual(["ARTESANATO E DESIGN", "DENISE LAGES"])
  })

  it("disciplina quebrada em tres linhas fica marcada para revisao", () => {
    const bloco = resultado[1].blocos.find(
      (b) => b.dia === "Terça" && b.faixas[0].inicio === "07:50",
    )
    expect(bloco?.disciplina).toBe("COMPOSIÇÃO PLÁSTICA E PRÁTICA ARTESANAL")
    expect(bloco?.docentes).toEqual(["JULIANA AGUIAR"])
    expect(bloco?.revisar).toBe(true)
  })

  it("linha final de laboratorio nao entra no docente", () => {
    const bloco = resultado[5].blocos.find(
      (b) => b.dia === "Segunda" && b.faixas[0].inicio === "20:40",
    )
    expect(bloco?.disciplina).toBe("INFORMÁTICA BÁSICA E APLICADA")
    expect(bloco?.docentes).toEqual(["WALDINIS"])
    expect(bloco?.laboratorio).toBe("LAB. CAD 2")
  })

  it("nenhum docente sai com barra e nenhuma disciplina e coisa de coordenação", () => {
    for (const pagina of [1, 2, 3, 4, 5]) {
      for (const b of resultado[pagina].blocos) {
        for (const d of b.docentes) expect(d).not.toContain("/")
        expect(b.disciplina ?? "").not.toMatch(/REUNI[ÃA]O PEDAG|COORDENAD|COORDENA[ÇC][ÃA]O/i)
      }
    }
  })
})
