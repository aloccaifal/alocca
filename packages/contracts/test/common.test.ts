import { areaSistema, nivelPermissao } from "@aloca/database/schema"
import { describe, expect, it } from "vitest"

import { AREAS, NIVEIS, ROTULO_DA_AREA, ROTULO_DO_NIVEL } from "../src/access"
import { busca, data, paginacao, POR_PAGINA_PADRAO } from "../src/common"

describe("data", () => {
  it("accepts a day of the calendar written as aaaa-mm-dd", () => {
    expect(data.parse("2026-02-28")).toBe("2026-02-28")
    expect(data.parse("2028-02-29")).toBe("2028-02-29")
  })

  it("refuses a day that does not exist and other formats", () => {
    expect(data.safeParse("2026-02-30").success).toBe(false)
    expect(data.safeParse("30/04/2026").success).toBe(false)
    expect(data.safeParse("2026-04-30T10:00").success).toBe(false)
  })
})

describe("paginacao", () => {
  it("starts on the first page with the default size", () => {
    expect(paginacao.parse({})).toEqual({ pagina: 1, porPagina: POR_PAGINA_PADRAO })
  })

  it("refuses a page size above the limit", () => {
    expect(paginacao.safeParse({ porPagina: 1000 }).success).toBe(false)
  })
})

describe("busca", () => {
  it("turns a blank search into no search", () => {
    expect(busca.parse("   ")).toBeUndefined()
    expect(busca.parse(" BPRI ")).toBe("BPRI")
  })
})

describe("acesso", () => {
  it("uses the areas and levels of the database enums, with a label for each", () => {
    expect(AREAS).toEqual(areaSistema.enumValues)
    expect(NIVEIS).toEqual(nivelPermissao.enumValues)
    expect(Object.keys(ROTULO_DA_AREA).sort()).toEqual([...AREAS].sort())
    expect(Object.keys(ROTULO_DO_NIVEL).sort()).toEqual([...NIVEIS].sort())
  })
})
