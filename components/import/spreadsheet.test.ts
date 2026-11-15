import { describe, expect, it, vi } from "vitest"

import {
  conferirLinhas,
  dataPl,
  diaPl,
  lerPlanilha,
  linhasValidas,
  numeroPl,
  parseCsv,
  planilhaModelo,
  repetidaAntes,
  turnoPl,
  type ConfigImportacao,
} from "./spreadsheet"

type Sala = { cod: string; tipo: string }

const cfgSalas: ConfigImportacao<Sala> = {
  titulo: "Importar salas por planilha",
  arquivoModelo: "modelo_salas.csv",
  chave: "o código da sala",
  instrucoes: ["Uma linha por sala."],
  campos: [
    { chave: "cod", titulo: "Código da sala", obrigatorio: true, exemplo: "BPRI-1-03" },
    { chave: "tipo", titulo: "Tipo", exemplo: "Sala convencional" },
  ],
  exemplo: [{ cod: "BPRI-1-03", tipo: "Sala convencional" }],
  ler: (b) => ({ cod: b.cod.toUpperCase(), tipo: b.tipo }),
  validar: (l, i, todas) => {
    if (!/^[A-Z]{2,6}-\w-\d+$/.test(l.cod)) return { problema: `Código fora do padrão: ${l.cod}` }
    if (repetidaAntes(todas, i, (x) => x.cod)) return { problema: "Sala repetida na planilha" }
    return { acao: l.cod === "BPRI-1-03" ? "atualiza" : "inclui" }
  },
  colunas: ["Código", "Tipo"],
  celulas: (l) => [l.cod, l.tipo],
  gravar: vi.fn(),
}

describe("ler CSV", () => {
  it("escolhe o separador pela primeira linha", () => {
    expect(parseCsv("a;b;c\n1;2;3")[1]).toEqual(["1", "2", "3"])
    expect(parseCsv("a,b,c\n1,2,3")[1]).toEqual(["1", "2", "3"])
  })

  it("lê campo entre aspas com separador, aspa dupla e quebra de linha", () => {
    const lidas = parseCsv('a,b\n"Lab, 1-02","dita ""sim""\nem duas linhas"')
    expect(lidas[1][0]).toBe("Lab, 1-02")
    expect(lidas[1][1]).toBe('dita "sim"\nem duas linhas')
  })

  it("tolera BOM, CRLF e linha em branco no meio", () => {
    const lidas = parseCsv("\uFEFFa,b\r\n1,2\r\n\r\n3,4\r\n")
    expect(lidas).toEqual([
      ["a", "b"],
      ["1", "2"],
      ["3", "4"],
    ])
  })
})

describe("conferir a planilha antes de gravar", () => {
  it("reclama de coluna obrigatória que falta", () => {
    const r = lerPlanilha("Nome,Tipo\nBPRI-1-03,Sala convencional", cfgSalas)
    expect(r.erro).toContain("Código da sala")
  })

  it("casa título sem acento e numerando as linhas a partir da 2", () => {
    const r = lerPlanilha("CÓDIGO DA SALA*,Tipo\nBPRI-1-03,Sala convencional\nBPRI-2-21,Laboratório", cfgSalas)
    expect(r.linhas?.map((l) => l.n)).toEqual([2, 3])
    const conferidas = conferirLinhas(cfgSalas, r.linhas!)
    expect(conferidas.map((c) => c.resultado.acao)).toEqual(["atualiza", "inclui"])
    expect(linhasValidas(conferidas)).toHaveLength(2)
  })

  it("linha com problema não entra nas graváveis e não arrasta as outras", () => {
    const r = lerPlanilha(
      "Código da sala,Tipo\nBPRI-1-03,Sala convencional\nruim,Sala convencional\nBPRI-2-21,Sala convencional",
      cfgSalas,
    )
    const conferidas = conferirLinhas(cfgSalas, r.linhas!)
    expect(conferidas[1].resultado.problema).toContain("padrão")
    expect(linhasValidas(conferidas).map((l) => l.cod)).toEqual(["BPRI-1-03", "BPRI-2-21"])
  })
})

describe("valores de célula", () => {
  it("aceita data brasileira e ISO, e rejeita o resto", () => {
    expect(dataPl("15/04/2026")).toBe("2026-04-15")
    expect(dataPl("2026-04-15")).toBe("2026-04-15")
    expect(dataPl("abril")).toBe("inválida")
    expect(dataPl("")).toBeNull()
  })

  it("reconhece turno e dia de semana", () => {
    expect(turnoPl("MANHÃ")).toBe("Manhã")
    expect(turnoPl("madrugada")).toBeNull()
    expect(diaPl("quarta-feira")).toBe(2)
    expect(diaPl("Sábado")).toBe(-1)
  })

  it("número aceita vírgula decimal e devolve NaN para lixo", () => {
    expect(numeroPl("42")).toBe(42)
    expect(numeroPl("2,5")).toBe(2.5)
    expect(numeroPl("")).toBeNull()
    expect(Number.isNaN(numeroPl("quarenta")!)).toBe(true)
  })
})

describe("planilha modelo", () => {
  it("marca obrigatória com asterisco e traz as linhas de exemplo", () => {
    const csv = planilhaModelo(cfgSalas)
    const lidas = parseCsv(csv)
    expect(lidas[0]).toEqual(["Código da sala *", "Tipo"])
    expect(lidas[1]).toEqual(["BPRI-1-03", "Sala convencional"])
  })
})
