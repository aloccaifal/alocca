import { cleanup, render } from "@testing-library/react"
import { House } from "lucide-react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SidebarProvider } from "@/components/ui/sidebar"

const { path } = vi.hoisted(() => ({ path: { value: "/" } }))
vi.mock("next/navigation", () => ({ usePathname: () => path.value }))

import { AppSidebar } from "./app-sidebar"

afterEach(cleanup)

/** Sidebar exige o provider (useSidebar); sem ele, ela nem renderiza. */
const renderSidebar = (ui: ReactNode) => render(<SidebarProvider>{ui}</SidebarProvider>)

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

  it("renders no badge when no item carries a count", () => {
    path.value = "/"
    renderSidebar(<AppSidebar />)
    expect(
      document.querySelectorAll('[data-slot="sidebar-menu-badge"]').length,
    ).toBe(0)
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
