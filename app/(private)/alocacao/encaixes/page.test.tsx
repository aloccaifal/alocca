import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import FitsPage from "./page"

afterEach(cleanup)

// O painel lê o searchParams dentro de um <Suspense>. O act assíncrono espera a
// promessa resolver, e as asserções olham a tela já com o painel que veio dela.
const renderPagina = async (aula?: string) =>
  act(async () => {
    render(
      FitsPage({
        searchParams: Promise.resolve(aula ? { aula } : {}),
      }),
    )
  })

describe("FitsPage", () => {
  it("says what the screen is and what it does", async () => {
    await renderPagina()
    expect(
      screen.getByRole("heading", { name: "Encaixes de aulas sem sala" }),
    ).toBeTruthy()
    expect(
      screen.getByText(/Aulas de contraturno, reoferta ou em conflito/),
    ).toBeTruthy()
  })

  it("lists the classes waiting for a room", async () => {
    await renderPagina()
    expect(screen.getByText("Aulas sem sala")).toBeTruthy()
    expect(screen.getByText("6 pendentes")).toBeTruthy()
  })

  it("opens the class the link asked for", async () => {
    await renderPagina("aula-reoferta-biologia")
    expect(screen.getByText("Reoferta de Biologia · Biologia")).toBeTruthy()
  })
})
