import { afterEach, describe, expect, it, vi } from "vitest"

const execute = vi.hoisted(() => vi.fn())
vi.mock("@aloca/database", () => ({ banco: () => ({ execute }) }))

import { bancoResponde } from "./saude"

afterEach(() => {
  execute.mockReset()
  vi.useRealTimers()
})

describe("bancoResponde", () => {
  it("é true quando o banco responde", async () => {
    execute.mockResolvedValue({ rows: [{ "?column?": 1 }] })
    expect(await bancoResponde()).toBe(true)
  })

  it("é false quando a consulta falha", async () => {
    execute.mockRejectedValue(new Error("connect ECONNREFUSED"))
    expect(await bancoResponde()).toBe(false)
  })

  it("é false no limite de tempo quando o banco não responde, sem esperar a conexão do pool", async () => {
    vi.useFakeTimers()
    execute.mockReturnValue(new Promise(() => {}))
    const resposta = bancoResponde(3000)
    await vi.advanceTimersByTimeAsync(3000)
    expect(await resposta).toBe(false)
  })

  it("a falha que chega depois do limite não vira rejeição sem tratamento", async () => {
    vi.useFakeTimers()
    let falhar!: (erro: Error) => void
    execute.mockReturnValue(new Promise((_, rejeitar) => (falhar = rejeitar)))
    const resposta = bancoResponde(3000)
    await vi.advanceTimersByTimeAsync(3000)
    expect(await resposta).toBe(false)
    falhar(new Error("tarde demais"))
    await vi.advanceTimersByTimeAsync(0)
  })
})
