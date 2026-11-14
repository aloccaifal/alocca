import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import FitsPage from "./page"

afterEach(cleanup)

const renderPagina = async (aula?: string) =>
  render(
    await FitsPage({
      searchParams: Promise.resolve(aula ? { aula } : {}),
    }),
  )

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
