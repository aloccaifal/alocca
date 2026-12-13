import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { router, signIn } = vi.hoisted(() => ({
  router: { replace: vi.fn(), refresh: vi.fn() },
  signIn: { username: vi.fn(), email: vi.fn() },
}))
vi.mock("next/navigation", () => ({ useRouter: () => router }))
vi.mock("@/lib/auth-client", () => ({ authCliente: { signIn } }))

import { destinoDepoisDeEntrar, LoginForm, mensagemDeEntrada } from "./login-form"

const ENTROU = { data: { user: { id: "1" } }, error: null }
const RECUSOU = (status: number, message?: string) => ({ data: null, error: { status, message } })

beforeEach(() => {
  vi.clearAllMocks()
  window.history.replaceState(null, "", "/login")
  signIn.username.mockResolvedValue(ENTROU)
  signIn.email.mockResolvedValue(ENTROU)
})
afterEach(cleanup)

function preencherEEntrar(usuario: string, senha: string) {
  fireEvent.change(screen.getByLabelText("Usuário"), { target: { value: usuario } })
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: senha } })
  fireEvent.submit(screen.getByRole("form", { name: "Entrar" }))
}

describe("LoginForm", () => {
  it("labels the username field Usuário and links it to a text input", () => {
    render(<LoginForm />)
    expect(screen.getByLabelText("Usuário").getAttribute("type")).toBe("text")
  })

  it("labels the password field Senha and links it to a password input", () => {
    render(<LoginForm />)
    expect(screen.getByLabelText("Senha").getAttribute("type")).toBe("password")
  })

  it("requires both fields and hints the browser autofill", () => {
    render(<LoginForm />)
    expect(screen.getByLabelText("Usuário").getAttribute("autocomplete")).toBe(
      "username",
    )
    expect(screen.getByLabelText("Senha").getAttribute("autocomplete")).toBe(
      "current-password",
    )
  })

  it("reveals the password and hides it again when the toggle is pressed", () => {
    render(<LoginForm />)
    const input = screen.getByLabelText("Senha")
    const show = screen.getByRole("button", { name: "Mostrar senha" })

    fireEvent.click(show)
    expect(input.getAttribute("type")).toBe("text")
    expect(screen.getByRole("button", { name: "Ocultar senha" })).toBeDefined()

    fireEvent.click(screen.getByRole("button", { name: "Ocultar senha" }))
    expect(input.getAttribute("type")).toBe("password")
  })

  it("does not submit when the password toggle is pressed", () => {
    render(<LoginForm />)
    expect(
      screen.getByRole("button", { name: "Mostrar senha" }).getAttribute("type"),
    ).toBe("button")
  })

  it("sends a forgotten password to the administrator, with no link to a page that does not exist", () => {
    render(<LoginForm />)
    expect(screen.getByText(/Peça uma nova ao administrador/)).toBeTruthy()
    expect(screen.queryByRole("link")).toBeNull()
  })

  it("never mentions the prototype in the copy", () => {
    const { container } = render(<LoginForm />)
    expect(container.textContent?.toLowerCase()).not.toMatch(/prot[oó]tipo/)
  })

  it("keeps the browser from navigating when the form is submitted", () => {
    render(<LoginForm />)
    // fireEvent.submit devolve false quando o preventDefault foi chamado
    expect(fireEvent.submit(screen.getByRole("form", { name: "Entrar" }))).toBe(
      false,
    )
  })
})

describe("LoginForm: entrada pelo Better Auth", () => {
  it("entra pelo login, sem os espaços das pontas, e vai para o início", async () => {
    render(<LoginForm />)
    preencherEEntrar("  paulo.lima ", "senha-do-paulo")

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"))
    expect(signIn.username).toHaveBeenCalledWith({ username: "paulo.lima", password: "senha-do-paulo" })
    expect(signIn.email).not.toHaveBeenCalled()
    expect(router.refresh).toHaveBeenCalled()
  })

  it("com @, entra pelo e-mail", async () => {
    render(<LoginForm />)
    preencherEEntrar("paulo.lima@ifal.edu.br", "senha-do-paulo")

    await waitFor(() => expect(signIn.email).toHaveBeenCalledWith({ email: "paulo.lima@ifal.edu.br", password: "senha-do-paulo" }))
  })

  it("volta para a página pedida antes do login", async () => {
    window.history.replaceState(null, "", "/login?de=%2Falocacao%2Fturmas")
    render(<LoginForm />)
    preencherEEntrar("paulo.lima", "senha-do-paulo")

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/alocacao/turmas"))
  })

  it("não segue endereço de fora do sistema", async () => {
    window.history.replaceState(null, "", "/login?de=%2F%2Fexemplo.com")
    render(<LoginForm />)
    preencherEEntrar("paulo.lima", "senha-do-paulo")

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"))
  })

  it("não segue barra invertida, que o navegador leria como outro site (%5C no endereço)", async () => {
    window.history.replaceState(null, "", "/login?de=%2F%5Cexemplo.com")
    render(<LoginForm />)
    preencherEEntrar("paulo.lima", "senha-do-paulo")

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"))
  })

  it("não segue ponto que a normalização transforma em outro site (/.//exemplo.com)", async () => {
    window.history.replaceState(null, "", "/login?de=%2F.%2F%2Fexemplo.com")
    render(<LoginForm />)
    preencherEEntrar("paulo.lima", "senha-do-paulo")

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"))
  })

  it("mostra o erro, não sai da tela e deixa tentar de novo", async () => {
    signIn.username.mockResolvedValue(RECUSOU(401, "Invalid username or password"))
    render(<LoginForm />)
    preencherEEntrar("paulo.lima", "errada-errada")

    expect((await screen.findByRole("alert")).textContent).toBe("Usuário ou senha incorretos.")
    expect(router.replace).not.toHaveBeenCalled()
    // O alerta pode aparecer um instante antes de a transição terminar.
    await waitFor(() => expect((screen.getByRole("button", { name: "Entrar" }) as HTMLButtonElement).disabled).toBe(false))
  })
})

describe("LoginForm: falhas de rede", () => {
  it("sem conexão, mostra o aviso e deixa tentar de novo", async () => {
    signIn.username.mockRejectedValue(new TypeError("Failed to fetch"))
    render(<LoginForm />)
    preencherEEntrar("paulo.lima", "senha-do-paulo")

    expect((await screen.findByRole("alert")).textContent).toMatch(/falar com o servidor/)
    expect(router.replace).not.toHaveBeenCalled()
  })
})

describe("destinoDepoisDeEntrar", () => {
  const ORIGEM = "http://localhost:3000"

  it("aceita página do sistema, com busca e âncora", () => {
    expect(destinoDepoisDeEntrar("/alocacao/turmas?aba=2#lista", ORIGEM)).toBe("/alocacao/turmas?aba=2#lista")
  })

  it("recusa endereços que o navegador leria como outro site", () => {
    for (const de of ["//exemplo.com", "/\\exemplo.com", "/\texemplo.com", "/\t/exemplo.com", "https://exemplo.com", "exemplo.com", "", null]) {
      expect(destinoDepoisDeEntrar(de, ORIGEM), JSON.stringify(de)).toBe("/")
    }
  })

  it("recusa o que vira // depois da normalização dos pontos", () => {
    for (const de of ["/.//exemplo.com", "/a/..//exemplo.com", "/%2e//exemplo.com", "/./././/exemplo.com?x=1"]) {
      expect(destinoDepoisDeEntrar(de, ORIGEM), de).toBe("/")
    }
  })

  it("mantém o caminho do sistema que passa pela normalização", () => {
    expect(destinoDepoisDeEntrar("/alocacao/./turmas", ORIGEM)).toBe("/alocacao/turmas")
    expect(destinoDepoisDeEntrar("/salas/../alocacao/turmas", ORIGEM)).toBe("/alocacao/turmas")
  })
})

describe("mensagemDeEntrada", () => {
  it("traduz cada recusa", () => {
    expect(mensagemDeEntrada({ status: 401 })).toBe("Usuário ou senha incorretos.")
    expect(mensagemDeEntrada({ status: 403, message: "Este usuário está inativo. Fale com o Administrador." })).toBe(
      "Este usuário está inativo. Fale com o Administrador.",
    )
    expect(mensagemDeEntrada({ status: 429 })).toMatch(/Muitas tentativas/)
    expect(mensagemDeEntrada({ status: 500 })).toMatch(/Não foi possível entrar agora/)
  })
})
