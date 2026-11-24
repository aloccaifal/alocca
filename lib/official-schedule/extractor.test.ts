import { readFile } from "node:fs/promises"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { ReadPage } from "./model"
import { fixturePath, fixtureAvailable } from "./fixtures/path"
import { ExtractionCancelled, analyzePage, extractDocument } from "../official-schedule/extractor"

const has = fixtureAvailable()
if (!has) console.warn("sem fixtures/schedule-excerpt.pdf — veja fixtures/generate.md")

const PAGES = [1, 2, 3, 4, 5, 6]
const DAYS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"]
const SHIFTS = ["Manhã", "Tarde", "Noite"]

let result: Record<number, ReadPage> = {}

beforeAll(async () => {
  if (!has) return
  const doc = await getDocument({
    data: new Uint8Array(await readFile(fixturePath())),
    isEvalSupported: false,
  }).promise
  for (const n of PAGES) {
    const page = await doc.getPage(n)
    result[n] = await analyzePage(page)
    page.cleanup()
  }
  await doc.destroy()
})

afterAll(() => {
  result = {}
})

const timeSlotsOf = (page: number) => result[page].blocks.flatMap((b) => b.timeSlots)
const blockOf = (page: number, day: string, start: string) =>
  result[page].blocks.find((b) => b.dia === day && b.timeSlots.some((f) => f.inicio === start))

describe.skipIf(!has)("extrator: estrutura da grade", () => {
  it("lê o título da página e os 20 blocos da grade cheia", () => {
    expect(result[2].title).toBe("EDIFICAÇÕES - 211C")
    expect(result[2].blocks).toHaveLength(20)
    expect(result[2].pending).toEqual([])
  })

  it("da ordem a cada faixa pelo rotulo da margem, nao pela posicao", () => {
    // No PDF, a 2ª aula da manhã é sempre a que começa às 07:50.
    const mondays = timeSlotsOf(2).filter((f) => f.turno === "Manhã" && f.order === 2)
    expect(mondays.length).toBeGreaterThan(0)
    for (const f of mondays) expect(f.inicio).toBe("07:50")
    expect(timeSlotsOf(4).find((f) => f.turno === "Manhã" && f.order === 1)?.inicio).toBe("07:00")
  })

  it("uma pagina de turma empilha turnos: manha e tarde na mesma pagina", () => {
    // Medido no documento real: 43 de 163 páginas de turma trazem dois turnos.
    expect(new Set(timeSlotsOf(2).map((f) => f.turno))).toEqual(new Set(["Manhã", "Tarde"]))
  })

  it("so usa os cinco dias e os tres turnos, com faixa entre 1 e 6", () => {
    for (const n of PAGES)
      for (const b of result[n].blocks) {
        expect(DAYS).toContain(b.dia)
        for (const f of b.timeSlots) {
          expect(SHIFTS).toContain(f.turno)
          expect(f.order).toBeGreaterThanOrEqual(1)
          expect(f.order).toBeLessThanOrEqual(6)
        }
      }
  })

  it("nunca transforma o separador de turno em faixa", () => {
    for (const f of timeSlotsOf(2)) expect(f.inicio).not.toBe(f.fim)
  })

  it("a noite tem no maximo 4 faixas, como no documento real", () => {
    const nightOrders = timeSlotsOf(5).filter((f) => f.turno === "Noite").map((f) => f.order)
    expect(nightOrders.length).toBeGreaterThan(0)
    for (const o of nightOrders) expect(o).toBeLessThanOrEqual(4)
  })

  it("avanca de turno pelos dois separadores antes de numerar a noite", () => {
    // Página só noturna: chegar em Noite/1ª = 18:50 exige ter contado os dois separadores.
    const all = timeSlotsOf(5)
    expect(new Set(all.map((f) => f.turno))).toEqual(new Set(["Noite"]))
    expect(all.find((f) => f.order === 1)?.inicio).toBe("18:50")
    expect(all.find((f) => f.order === 4)?.inicio).toBe("21:30")
  })

  it("grade publicada vazia nao e falha: zero blocos e nenhuma pendencia", () => {
    expect(result[6].title).toBe("LICENCIATURA EM QUÍMICA - 2º Período")
    expect(result[6].blocks).toEqual([])
    expect(result[6].pending).toEqual([])
  })

  it("capa de curso nao tem grade e mantem o titulo", () => {
    expect(result[1].title).toBe("CURSO DE EDIFICAÇÕES")
    expect(result[1].blocks).toEqual([])
  })

  it("capa com a reunião pedagógica em faixas: a célula é reconhecida e não vira aula", () => {
    // A célula da reunião, com muitos docentes, vem em faixas diagonais. Antes ela não era
    // reconhecida e o texto sobrava como "fora de célula"; agora é célula, e reunião não é aula.
    expect(result[3].title).toBe("CURSO DE QUÍMICA")
    expect(result[3].blocks).toEqual([])
    expect(result[3].pending).toEqual([])
  })

  it("devolve o numero da pagina no recorte", () => {
    expect(result[3].pagina).toBe(3)
  })
})

describe.skipIf(!has)("extrator: texto da célula", () => {
  it("duas linhas viram disciplina e docente", () => {
    const block = blockOf(4, "Segunda", "07:00")
    expect(block?.disciplina).toBe("MATEMÁTICA")
    expect(block?.teachers).toEqual(["INGRID SAMPAIO"])
    expect(block?.lab).toBeNull()
    expect(block?.review).toBe(false)
    expect(block?.originalRows).toEqual(["MATEMÁTICA", "INGRID SAMPAIO"])
  })

  it("celula com laboratorio em linha propria sai limpa, com o lab separado", () => {
    const block = blockOf(2, "Segunda", "07:00")
    expect(block?.disciplina).toBe("DESENHO ARQUITETÔNICO I")
    expect(block?.teachers).toEqual(["SDENISON DE ARAUJO"])
    expect(block?.lab).toBe("LAB. DESENHO 1")
    // tres linhas com um vão claro antes do docente: lida sem precisar de revisao
    expect(block?.review).toBe(false)
  })

  it("linha final de laboratorio nao entra no docente", () => {
    const block = blockOf(5, "Segunda", "20:40")
    expect(block?.disciplina).toBe("INFORMÁTICA BÁSICA E APLICADA")
    expect(block?.teachers).toEqual(["WALDINIS"])
    expect(block?.lab).toBe("LAB. CAD 2")
  })

  it("nome de docente quebrado em duas linhas vira um nome so", () => {
    const teachers = result[2].blocks.flatMap((b) => b.teachers)
    expect(teachers).toContain("MARIA REGINA GONÇALVES")
    expect(teachers).not.toContain("GONÇALVES")
  })

  it("nenhum docente sai com barra e nenhuma disciplina e coisa de coordenação", () => {
    for (const n of PAGES)
      for (const b of result[n].blocks) {
        for (const d of b.teachers) expect(d).not.toContain("/")
        expect(b.disciplina ?? "").not.toMatch(/REUNI[ÃA]O PEDAG|COORDENAD|COORDENA[ÇC][ÃA]O/i)
      }
  })
})

describe.skipIf(!has)("progresso e cancelamento da extração", () => {
  it("reporta cada página lida com o total e o título da página", async () => {
    const pdf = await readFile(fixturePath())
    const seen: number[] = []
    const titles: (string | null)[] = []
    await extractDocument(new Uint8Array(pdf), "todas", {
      onProgress: ({ pagesRead, total, title: titulo }) => {
        expect(total).toBe(6)
        seen.push(pagesRead)
        titles.push(titulo)
      },
    })
    expect(seen).toEqual([1, 2, 3, 4, 5, 6])
    expect(titles.length).toBe(6)
  })

  it("cancelar no meio devolve ExtracaoCancelada", async () => {
    const pdf = await readFile(fixturePath())
    const controller = new AbortController()
    let call = 0
    await expect(
      extractDocument(new Uint8Array(pdf), "todas", {
        signal: controller.signal,
        onProgress: () => {
          if (++call === 2) controller.abort()
        },
      }),
    ).rejects.toBeInstanceOf(ExtractionCancelled)
  })

  it("sinal já cancelado antes de começar não lê página nenhuma", async () => {
    const pdf = await readFile(fixturePath())
    const cancelled = new AbortController()
    cancelled.abort()
    let parsed = 0
    await expect(
      extractDocument(new Uint8Array(pdf), "todas", {
        signal: cancelled.signal,
        onProgress: () => parsed++,
      }),
    ).rejects.toBeInstanceOf(ExtractionCancelled)
    expect(parsed).toBe(0)
  })
})
