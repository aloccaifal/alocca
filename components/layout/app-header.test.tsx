import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SidebarProvider } from "@/components/ui/sidebar"

const { path, router, signOut } = vi.hoisted(() => ({
  path: { value: "/" },
  router: { replace: vi.fn(), refresh: vi.fn() },
  signOut: vi.fn(async () => ({ data: { success: true } })),
}))
vi.mock("next/navigation", () => ({ usePathname: () => path.value, useRouter: () => router }))
vi.mock("@/lib/auth-client", () => ({ authCliente: { signOut } }))

import { AppHeader, type UsuarioDoCabecalho } from "./app-header"

const PAULO: UsuarioDoCabecalho = { nome: "Paulo Henrique Lima", iniciais: "PL", papel: "Administrador" }

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

/** SidebarTrigger usa useSidebar; sem provider, o header nem renderiza. */
const renderHeader = (ui: ReactNode) => render(<SidebarProvider>{ui}</SidebarProvider>)

// textContent concatena os <li> sem separador: "AlocaçãoTurmas" é como se lê
// a lista, não erro de digitação.
const trail = () => screen.getByLabelText("breadcrumb").textContent

describe("AppHeader", () => {
  it("shows a single crumb on the root", () => {
    path.value = "/"
    renderHeader(<AppHeader usuario={PAULO} />)
    expect(trail()).toBe("Início")
  })

  it("shows group then page on a nested route", () => {
    path.value = "/alocacao/turmas"
    renderHeader(<AppHeader usuario={PAULO} />)
    expect(trail()).toBe("AlocaçãoTurmas")
  })

  it("the allocation page has two crumbs called Alocação without a duplicated key", () => {
    path.value = "/alocacao/turmas/12-211c-manha/alocar"
    const erro = vi.spyOn(console, "error").mockImplementation(() => {})
    renderHeader(<AppHeader usuario={PAULO} />)
    expect(trail()).toBe("AlocaçãoTurmas211CAlocação")
    expect(erro.mock.calls.some((c) => String(c[0]).includes("same key"))).toBe(false)
    erro.mockRestore()
  })

  it("marks the last crumb as the current page", () => {
    path.value = "/alocacao/turmas"
    renderHeader(<AppHeader usuario={PAULO} />)
    expect(screen.getByText("Turmas").getAttribute("aria-current")).toBe("page")
  })

  it("lets each step above the current page be clicked", () => {
    /*
      Estar no detalhe da turma e querer voltar à lista é o uso mais comum da
      trilha. Sem href no degrau do item, "Turmas" era texto e não levava a
      lugar nenhum.
    */
    path.value = "/alocacao/turmas/912c-manha"
    renderHeader(<AppHeader usuario={PAULO} />)
    expect(screen.getByRole("link", { name: "Turmas" }).getAttribute("href")).toBe(
      "/alocacao/turmas",
    )
    // O grupo não tem página: continua texto.
    expect(screen.queryByRole("link", { name: "Alocação" })).toBeNull()
    // E a página em que se está não é link de si mesma.
    expect(screen.getByText("912C").getAttribute("aria-current")).toBe("page")
  })

  const semestres = {
    atual: { id: 2, codigo: "2026.2", anoLetivo: "2026.1/2026.2", situacao: "de_trabalho" as const },
    opcoes: [
      { id: 3, codigo: "2027.1", situacao: "em_preparacao" as const },
      { id: 2, codigo: "2026.2", situacao: "de_trabalho" as const },
      { id: 1, codigo: "2026.1", situacao: "encerrado" as const },
    ],
  }

  it("mostra o semestre que as telas usam, com o ano letivo", () => {
    path.value = "/"
    renderHeader(<AppHeader usuario={PAULO} semestre={semestres} escolher={vi.fn()} />)
    const seletor = screen.getByLabelText("Semestre das telas") as HTMLSelectElement
    expect(seletor.value).toBe("2")
    expect([...seletor.options].map((o) => o.textContent)).toEqual(["2027.1 · em preparação", "2026.2 · de trabalho", "2026.1 · encerrado"])
    expect(screen.getByText("ano letivo do técnico: 2026.1/2026.2")).toBeDefined()
  })

  it("escolher outro semestre grava a escolha e recarrega as telas", async () => {
    path.value = "/"
    const escolher = vi.fn(async () => ({ ok: true as const, dados: { id: 3, codigo: "2027.1" } }))
    renderHeader(<AppHeader usuario={PAULO} semestre={semestres} escolher={escolher} />)
    fireEvent.change(screen.getByLabelText("Semestre das telas"), { target: { value: "3" } })
    await waitFor(() => expect(router.refresh).toHaveBeenCalled())
    expect(escolher).toHaveBeenCalledWith(3)
  })

  it("a recusa da escolha aparece e o seletor volta", async () => {
    path.value = "/"
    const escolher = vi.fn(async () => ({ ok: false as const, motivo: "Semestre não encontrado. Atualize a tela e tente de novo." }))
    renderHeader(<AppHeader usuario={PAULO} semestre={semestres} escolher={escolher} />)
    fireEvent.change(screen.getByLabelText("Semestre das telas"), { target: { value: "3" } })
    expect(await screen.findByText("Semestre não encontrado. Atualize a tela e tente de novo.")).toBeDefined()
    expect((screen.getByLabelText("Semestre das telas") as HTMLSelectElement).value).toBe("2")
  })

  it("vendo um semestre que não é o de trabalho, o cabeçalho avisa", () => {
    path.value = "/"
    renderHeader(
      <AppHeader usuario={PAULO} semestre={{ ...semestres, atual: { id: 1, codigo: "2026.1", anoLetivo: null, situacao: "encerrado" } }} escolher={vi.fn()} />,
    )
    expect(screen.getByText("encerrado: só consulta")).toBeDefined()
  })

  it("sem semestre no banco, diz isso e leva a Semestres", () => {
    path.value = "/"
    renderHeader(<AppHeader usuario={PAULO} semestre={null} escolher={vi.fn()} />)
    const link = screen.getByRole("link", { name: /Sem semestre de trabalho/ })
    expect(link.getAttribute("href")).toBe("/preparacao/semestres")
  })

  it("shows the signed-in user with initials and role", () => {
    path.value = "/"
    renderHeader(<AppHeader usuario={PAULO} />)
    expect(screen.getByText("Paulo Henrique Lima")).toBeDefined()
    expect(screen.getByText("PL")).toBeDefined()
    expect(screen.getByText("papel: Administrador")).toBeDefined()
  })

  it("waits for the session without showing anybody's name", () => {
    path.value = "/"
    renderHeader(<AppHeader usuario={null} />)
    expect(screen.getByLabelText("Carregando a conta")).toBeDefined()
    expect(screen.queryByRole("button", { name: /Menu da conta/ })).toBeNull()
  })

  it("signs out through Better Auth and goes to the login page", async () => {
    path.value = "/"
    renderHeader(<AppHeader usuario={PAULO} />)
    const gatilho = screen.getByRole("button", { name: "Menu da conta de Paulo Henrique Lima" })
    fireEvent.pointerDown(gatilho, { button: 0, ctrlKey: false })
    fireEvent.click(gatilho)

    fireEvent.click(await screen.findByRole("menuitem", { name: "Sair" }))

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"))
    expect(signOut).toHaveBeenCalledOnce()
  })

  it("stays on the page and warns when signing out fails", async () => {
    signOut.mockResolvedValueOnce({ data: null, error: { status: 500 } } as never)
    path.value = "/"
    renderHeader(<AppHeader usuario={PAULO} />)
    const gatilho = screen.getByRole("button", { name: "Menu da conta de Paulo Henrique Lima" })
    fireEvent.pointerDown(gatilho, { button: 0, ctrlKey: false })
    fireEvent.click(gatilho)

    fireEvent.click(await screen.findByRole("menuitem", { name: "Sair" }))

    expect((await screen.findByRole("alert")).textContent).toBe("Não foi possível sair. Tente de novo.")
    expect(router.replace).not.toHaveBeenCalled()
  })
})
