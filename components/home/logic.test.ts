import { describe, expect, it } from "vitest"

import { etapasDaInicio, kpisDaInicio, pluralMudancas, primeiroNome, progressoPct, saudacaoPorHora, SEM_LEITURA } from "./logic"

describe("saudacaoPorHora", () => {
  it.each([
    [5, "Bom dia"],
    [11, "Bom dia"],
    [12, "Boa tarde"],
    [17, "Boa tarde"],
    [18, "Boa noite"],
    [23, "Boa noite"],
    [0, "Boa noite"],
    [4, "Boa noite"],
  ])("%ih → %s", (hora, esperado) => {
    expect(saudacaoPorHora(hora)).toBe(esperado)
  })
})

describe("primeiroNome", () => {
  it("drops the middle and last names", () => {
    expect(primeiroNome("Paulo Henrique Lima")).toBe("Paulo")
  })

  it("handles a single name", () => {
    expect(primeiroNome("Marina")).toBe("Marina")
  })

  it("trims extra whitespace", () => {
    expect(primeiroNome("   Ana   da Silva")).toBe("Ana")
  })

  it("returns empty for empty input instead of throwing", () => {
    expect(primeiroNome("")).toBe("")
  })
})

describe("progressoPct", () => {
  it("is the ratio rounded to a whole percent", () => {
    expect(progressoPct(22, 25)).toBe(88)
    expect(progressoPct(18, 21)).toBe(86)
    expect(progressoPct(9, 9)).toBe(100)
  })

  it("is zero when nothing is done", () => {
    expect(progressoPct(0, 9)).toBe(0)
  })

  it("never divides by zero when the total is unknown", () => {
    expect(progressoPct(0, 0)).toBe(0)
  })

  it("clamps an over-shot count to 100", () => {
    expect(progressoPct(30, 25)).toBe(100)
  })

  it("clamps a negative count to 0", () => {
    expect(progressoPct(-3, 25)).toBe(0)
  })
})

describe("pluralMudancas", () => {
  it.each([
    [0, "0 mudanças"],
    [1, "1 mudança"],
    [4, "4 mudanças"],
  ] as const)("%i → %s", (n, esperado) => {
    expect(pluralMudancas(n)).toBe(esperado)
  })
})

describe("kpisDaInicio", () => {
  const turmas = { total: 21, comSala: 18, acimaDaCapacidade: 1, sobraDeCadeiras: 2 }
  const painel = { aviso: null, turmas, horario: null, vistoria: null, encaixes: null, mapa: null }
  const porId = (lista: ReturnType<typeof kpisDaInicio>) => Object.fromEntries(lista.map((k) => [k.id, k]))

  it("takes the numbers from the classes and the pendências", () => {
    const k = porId(kpisDaInicio(painel, 11))
    expect(k["salas-referencia"]).toMatchObject({ valor: 18, sufixo: "de 21", tom: "erro" })
    expect(k.pendencias).toMatchObject({ valor: 11, tom: "alerta" })
    expect(k["acima-capacidade"]).toMatchObject({ valor: 1, tom: "erro" })
    expect(k["sobra-cadeiras"]).toMatchObject({ valor: 2 })
  })

  it("turns ok when there is nothing left to solve", () => {
    const k = porId(kpisDaInicio({ ...painel, turmas: { ...turmas, comSala: 21, acimaDaCapacidade: 0 } }, 0))
    expect(k["salas-referencia"].tom).toBe("ok")
    expect(k.pendencias.tom).toBe("ok")
    expect(k["acima-capacidade"].tom).toBe("ok")
  })

  it("leaves the number out when it could not be read", () => {
    const k = porId(kpisDaInicio({ ...painel, turmas: null }, null))
    expect(Object.values(k).map((x) => x.valor)).toEqual([null, null, null, null])
    expect(porId(kpisDaInicio(undefined, null))["salas-referencia"].valor).toBeNull()
  })
})

describe("etapasDaInicio", () => {
  const painel = {
    aviso: null,
    turmas: { total: 21, comSala: 18, acimaDaCapacidade: 0, sobraDeCadeiras: 0 },
    horario: { ultima: { numero: 2, em: "2026-03-03T13:00:00.000Z" } },
    vistoria: { feitas: 22, total: 25 },
    encaixes: { comSala: 3, total: 9 },
    mapa: null,
  }

  it("describes each step with the database numbers", () => {
    expect(etapasDaInicio(painel)).toEqual([
      { rotulo: "Horário oficial importado", valor: "versão 2 · 03/03/2026", concluida: true },
      { rotulo: "Vistoria das salas", valor: "22 de 25 salas vistoriadas", atual: 22, total: 25 },
      { rotulo: "Turmas com sala de referência", valor: "18 de 21", atual: 18, total: 21 },
      { rotulo: "Aulas de encaixe", valor: "3 de 9 com sala", atual: 3, total: 9 },
    ])
  })

  it("says what is missing before the schedule is imported", () => {
    const [horario, , turmas, encaixes] = etapasDaInicio({
      ...painel,
      horario: { ultima: null },
      turmas: { total: 0, comSala: 0, acimaDaCapacidade: 0, sobraDeCadeiras: 0 },
      encaixes: { comSala: 0, total: 0 },
    })
    expect(horario).toEqual({ rotulo: "Horário oficial importado", valor: "Nenhuma versão importada" })
    expect(turmas.valor).toBe("Nenhuma turma no semestre")
    expect(encaixes).toMatchObject({ valor: "Nenhuma aula para encaixar", concluida: true })
  })

  it("shows a dash for the part the person cannot read", () => {
    const etapas = etapasDaInicio({ ...painel, horario: null, vistoria: null, turmas: null, encaixes: null })
    expect(etapas.map((e) => e.valor)).toEqual([SEM_LEITURA, SEM_LEITURA, SEM_LEITURA, SEM_LEITURA])
  })
})
