import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { changePassword } = vi.hoisted(() => ({ changePassword: vi.fn() }))
vi.mock("@/lib/auth-client", () => ({ authCliente: { changePassword } }))

import { mensagemDaTroca, problemaNaSenhaNova, TrocarSenhaForm } from "./change-password-form"

beforeEach(() => {
  vi.clearAllMocks()
  changePassword.mockResolvedValue({ data: { token: null }, error: null })
})
afterEach(cleanup)

function trocar(atual: string, nova: string, confirmacao = nova) {
  fireEvent.change(screen.getByLabelText("Senha atual"), { target: { value: atual } })
  fireEvent.change(screen.getByLabelText("Senha nova"), { target: { value: nova } })
  fireEvent.change(screen.getByLabelText("Confirme a senha nova"), { target: { value: confirmacao } })
  fireEvent.submit(screen.getByRole("form", { name: "Trocar senha" }))
}

describe("TrocarSenhaForm", () => {
  it("troca a senha pelo Better Auth e encerra as outras sessões", async () => {
    render(<TrocarSenhaForm />)
    trocar("senha-gerada", "senha-escolhida")

    expect((await screen.findByRole("status")).textContent).toMatch(/^Senha trocada/)
    expect(changePassword).toHaveBeenCalledWith({
      currentPassword: "senha-gerada",
      newPassword: "senha-escolhida",
      revokeOtherSessions: true,
    })
  })

  it("não envia senha curta nem confirmação diferente", () => {
    render(<TrocarSenhaForm />)
    trocar("senha-gerada", "curta")
    expect(screen.getByRole("alert").textContent).toMatch(/de 8 a 128/)

    trocar("senha-gerada", "senha-escolhida", "outra-coisa")
    expect(screen.getByRole("alert").textContent).toBe("A confirmação não é igual à senha nova.")
    expect(changePassword).not.toHaveBeenCalled()
  })

  it("avisa quando a senha atual não confere", async () => {
    changePassword.mockResolvedValue({ data: null, error: { status: 400, code: "INVALID_PASSWORD", message: "Invalid password" } })
    render(<TrocarSenhaForm />)
    trocar("errada-errada", "senha-escolhida")

    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("A senha atual não confere."))
  })

  it("sem conexão, mostra o aviso em vez de quebrar a tela", async () => {
    changePassword.mockRejectedValue(new TypeError("Failed to fetch"))
    render(<TrocarSenhaForm />)
    trocar("senha-gerada", "senha-escolhida")

    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/falar com o servidor/))
  })
})

describe("problemaNaSenhaNova", () => {
  it("aceita de 8 a 128 caracteres, com confirmação igual", () => {
    expect(problemaNaSenhaNova("12345678", "12345678")).toBeNull()
    expect(problemaNaSenhaNova("x".repeat(128), "x".repeat(128))).toBeNull()
    expect(problemaNaSenhaNova("x".repeat(129), "x".repeat(129))).toMatch(/de 8 a 128/)
  })
})

describe("mensagemDaTroca", () => {
  it("distingue a senha atual errada da senha nova fora do tamanho, que vêm com o mesmo status 400", () => {
    expect(mensagemDaTroca({ code: "INVALID_PASSWORD" })).toBe("A senha atual não confere.")
    expect(mensagemDaTroca({ code: "PASSWORD_TOO_LONG" })).toMatch(/de 8 a 128/)
    expect(mensagemDaTroca({ code: "OUTRO" })).toMatch(/Tente de novo/)
  })
})
