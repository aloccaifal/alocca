import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { registrarPendenciasDaImportacao } from "@/components/backlog/store"

import { MarcarVersaoButton } from "./mark-version-button"
import { resetarVersoesMapa } from "./versions-store"

afterEach(() => {
  cleanup()
  registrarPendenciasDaImportacao([])
})
beforeEach(resetarVersoesMapa)

const abrir = () => fireEvent.click(screen.getByRole("button", { name: "Marcar versão como divulgada" }))

describe("MarcarVersaoButton", () => {
  it("avisa das pendências que o servidor contou", () => {
    render(<MarcarVersaoButton totalDePendencias={2} />)
    abrir()
    expect(screen.getByText("Ainda há 2 pendências.")).toBeTruthy()
  })

  it("soma as aulas do PDF que a última importação deixou de fora", () => {
    render(<MarcarVersaoButton totalDePendencias={0} />)
    act(() =>
      registrarPendenciasDaImportacao([
        { turma: "211C Manhã", disciplina: "Desenho", dia: "Segunda", faixas: [1, 2], motivo: "aula_manual", aulaManualId: 3 },
      ]),
    )
    abrir()
    expect(screen.getByText("Ainda há 1 pendência.")).toBeTruthy()
  })

  it("sem a contagem do servidor (chegando ou com falha), não diz que está tudo certo", () => {
    render(<MarcarVersaoButton />)
    abrir()
    expect(screen.getByText(/Não deu para contar as pendências/)).toBeTruthy()
    expect(screen.queryByText(/Ainda há/)).toBeNull()
  })

  it("sem pendências, não avisa", () => {
    render(<MarcarVersaoButton totalDePendencias={0} />)
    abrir()
    expect(screen.queryByText(/Ainda há/)).toBeNull()
  })
})
