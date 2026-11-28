import { cleanup, render } from "@testing-library/react"
import { House } from "lucide-react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"


import { SidebarProvider } from "@/components/ui/sidebar"

const { path } = vi.hoisted(() => ({ path: { value: "/" } }))
vi.mock("next/navigation", () => ({ usePathname: () => path.value }))

import { AppSidebar } from "./app-sidebar"

afterEach(() => {
  cleanup()
})

/** Sidebar exige o provider (useSidebar); sem ele, ela nem renderiza. */
const renderSidebar = (ui: ReactNode) => render(<SidebarProvider>{ui}</SidebarProvider>)

/** Recolhida é o estado em que a barra vira trilho de ícones. */
const renderRecolhida = (ui: ReactNode) =>
  render(<SidebarProvider defaultOpen={false}>{ui}</SidebarProvider>)

const buttons = () =>
  [...document.querySelectorAll('[data-slot="sidebar-menu-button"]')]

const activeLabels = () =>
  buttons()
    .filter((el) => el.getAttribute("data-active") === "true")
    .map((el) => el?.textContent?.trim())

describe("AppSidebar", () => {
  it("renders one button per menu item", () => {
    path.value = "/"
    renderSidebar(<AppSidebar />)
    expect(buttons().length).toBe(15)
  })

  it("leaves out the screens of the areas the roles cannot access", () => {
    path.value = "/"
    const permissoes = {
      semestres: "consultar",
      cadastros: "consultar_e_alterar",
      vistoria: "consultar",
      horario_oficial: "consultar",
      alocacao: "consultar_e_alterar",
      disponibilidade_e_reservas: "consultar_e_alterar",
      mapa_de_salas: "consultar_e_alterar",
      administracao: "sem_acesso",
    } as const
    renderSidebar(<AppSidebar permissoes={permissoes} />)
    expect(buttons().length).toBe(14)
    expect(buttons().some((b) => b.textContent?.includes("Usuários e papéis"))).toBe(false)
  })

  it("marks Início active on /", () => {
    path.value = "/"
    renderSidebar(<AppSidebar />)
    expect(activeLabels()).toEqual(["Início"])
  })

  it("marks Turmas active on /alocacao/turmas", () => {
    path.value = "/alocacao/turmas"
    renderSidebar(<AppSidebar />)
    expect(activeLabels()).toEqual(["Turmas"])
  })

  it("keeps Turmas active on a child route", () => {
    path.value = "/alocacao/turmas/911C"
    renderSidebar(<AppSidebar />)
    expect(activeLabels()).toEqual(["Turmas"])
  })

  it("collapses to the icon rail, not off-canvas", () => {
    path.value = "/"
    renderRecolhida(<AppSidebar />)
    expect(
      document.querySelector('[data-slot="sidebar"]')?.getAttribute("data-collapsible"),
    ).toBe("icon")
  })

  it("names every item in a tooltip, so the rail is not blind", () => {
    path.value = "/"
    renderRecolhida(<AppSidebar />)
    expect(buttons().length).toBe(15)
    expect(buttons().every((b) => b.hasAttribute("data-state"))).toBe(true)
  })

  it("puts the brand bar on the active item only", () => {
    path.value = "/alocacao/pendencias"
    renderSidebar(<AppSidebar />)
    const bars = document.querySelectorAll("[data-nav-marca]")
    expect(bars.length).toBe(1)
    expect(bars[0]?.closest('[data-slot="sidebar-menu-button"]')?.textContent).toBe(
      "Pendências",
    )
  })

  const insignias = () => [...document.querySelectorAll('[data-slot="sidebar-menu-badge"]')]

  it("shows one badge in the menu: the pendências counted by the server", () => {
    path.value = "/"
    renderSidebar(<AppSidebar totalDePendencias={3} />)
    expect(insignias().map((b) => b.textContent)).toEqual(["3"])
    expect(
      insignias()[0]?.closest('[data-slot="sidebar-menu-item"]')?.textContent,
    ).toContain("Pendências")
  })

  it("shows no badge while the count has not arrived (or could not be read)", () => {
    path.value = "/"
    renderSidebar(<AppSidebar />)
    expect(insignias()).toEqual([])
  })

  it("renders a destructive badge only when the count is above zero", () => {
    path.value = "/"
    renderSidebar(
      <AppSidebar
        groups={[
          {
            slug: "x",
            label: "X",
            items: [
              { label: "Com", href: "/x/com", icon: House, badge: 7 },
              { label: "Sem", href: "/x/sem", icon: House, badge: 0 },
              { label: "Negativo", href: "/x/neg", icon: House, badge: -3 },
            ],
          },
        ]}
      />,
    )
    const badges = document.querySelectorAll('[data-slot="sidebar-menu-badge"]')
    expect(badges.length).toBe(1)
    expect(badges[0]?.textContent).toBe("7")
    expect(badges[0]?.className).toContain("bg-destructive")
  })
})
