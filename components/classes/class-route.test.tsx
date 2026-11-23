import { cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const notFound = vi.fn()
vi.mock("next/navigation", () => ({ notFound: () => notFound() }))

import { useTurmaDaRota } from "./class-route"
import { marcarHorarioCarregado, resetarTurmas, restaurarHorarioDoBanco } from "./store"

describe("useTurmaDaRota", () => {
  beforeEach(() => {
    resetarTurmas()
    notFound.mockClear()
  })
  afterEach(cleanup)

  it("não dá 404 antes de o horário do banco chegar", () => {
    const { result } = renderHook(() => useTurmaDaRota("proeja-em-artesanato-1-p-manha"))
    expect(result.current).toBeNull()
    expect(notFound).not.toHaveBeenCalled()
  })

  it("acha a turma do banco depois que o horário chega", () => {
    restaurarHorarioDoBanco([
      { curso: "Artesanato", codigo: "PROEJA EM ARTESANATO - 1º P", turno: "Manhã", dia: "Segunda", faixa: 1, disciplina: "Desenho", docente: "", local: "" },
    ])
    marcarHorarioCarregado()
    const { result } = renderHook(() => useTurmaDaRota("proeja-em-artesanato-1-p-manha"))
    expect(result.current?.codigo).toBe("PROEJA EM ARTESANATO - 1º P")
    expect(notFound).not.toHaveBeenCalled()
  })

  it("aceita o slug ainda codificado", () => {
    marcarHorarioCarregado()
    const { result } = renderHook(() => useTurmaDaRota(encodeURIComponent("211c-manha")))
    expect(result.current?.codigo).toBe("211C")
  })

  it("dá 404 para turma que não existe depois de carregar", () => {
    marcarHorarioCarregado()
    renderHook(() => useTurmaDaRota("999x-noite"))
    expect(notFound).toHaveBeenCalled()
  })
})
