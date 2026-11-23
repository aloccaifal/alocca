import { describe, expect, it } from "vitest"

import { statusDoErro } from "./http-status"

/** Os erros do serviço têm `tipo`; a tabela é a de `packages/services/src/errors.ts`. */
const erro = (tipo: string) => Object.assign(new Error("x"), { tipo })

describe("statusDoErro", () => {
  it("dá o código HTTP de cada tipo de erro do serviço", () => {
    expect(statusDoErro(erro("sem_permissao"))).toBe(403)
    expect(statusDoErro(erro("nao_encontrado"))).toBe(404)
    expect(statusDoErro(erro("entrada_invalida"))).toBe(400)
    expect(statusDoErro(erro("conflito"))).toBe(409)
    expect(statusDoErro(erro("regra"))).toBe(422)
  })

  it("erro que não é do serviço é 500", () => {
    expect(statusDoErro(new Error("x"))).toBe(500)
    expect(statusDoErro("texto")).toBe(500)
  })
})
