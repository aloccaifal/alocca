import { cleanup, render, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SidebarProvider } from "@/components/ui/sidebar"

const { path } = vi.hoisted(() => ({ path: { value: "/" } }))
vi.mock("next/navigation", () => ({ usePathname: () => path.value }))

import { AppHeader } from "./app-header"

afterEach(cleanup)

/** SidebarTrigger usa useSidebar; sem provider, o header nem renderiza. */
const renderHeader = (ui: ReactNode) => render(<SidebarProvider>{ui}</SidebarProvider>)

// textContent concatena os <li> sem separador: "AlocaçãoTurmas" é como se lê
// a lista, não erro de digitação.
const trail = () => screen.getByLabelText("breadcrumb").textContent

describe("AppHeader", () => {
  it("shows a single crumb on the root", () => {
    path.value = "/"
    renderHeader(<AppHeader />)
    expect(trail()).toBe("Início")
  })

  it("shows group then page on a nested route", () => {
    path.value = "/alocacao/turmas"
    renderHeader(<AppHeader />)
    expect(trail()).toBe("AlocaçãoTurmas")
  })

  it("marks the last crumb as the current page", () => {
    path.value = "/alocacao/turmas"
    renderHeader(<AppHeader />)
    expect(screen.getByText("Turmas").getAttribute("aria-current")).toBe("page")
  })

  it("lets each step above the current page be clicked", () => {
    /*
      Estar no detalhe da turma e querer voltar à lista é o uso mais comum da
      trilha. Sem href no degrau do item, "Turmas" era texto e não levava a
      lugar nenhum.
    */
    path.value = "/alocacao/turmas/912c-manha"
    renderHeader(<AppHeader />)
    expect(screen.getByRole("link", { name: "Turmas" }).getAttribute("href")).toBe(
      "/alocacao/turmas",
    )
    // O grupo não tem página: continua texto.
    expect(screen.queryByRole("link", { name: "Alocação" })).toBeNull()
    // E a página em que se está não é link de si mesma.
    expect(screen.getByText("912C").getAttribute("aria-current")).toBe("page")
  })

  it("shows the working semester control with its value", () => {
    path.value = "/"
    renderHeader(<AppHeader />)
    expect(screen.getByText("Semestre de trabalho")).toBeDefined()
    expect(screen.getByText("2026.1")).toBeDefined()
    expect(
      screen.getByText("ano letivo do técnico: 2026.1/2026.2"),
    ).toBeDefined()
  })

  it("shows the signed-in user with initials and role", () => {
    path.value = "/"
    renderHeader(<AppHeader />)
    expect(screen.getByText("Paulo Henrique Lima")).toBeDefined()
    expect(screen.getByText("PL")).toBeDefined()
    expect(screen.getByText("papel: alocação")).toBeDefined()
  })
})
