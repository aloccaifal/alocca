import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { changePassword } = vi.hoisted(() => ({ changePassword: vi.fn() }))
vi.mock("@/lib/auth-cliente", () => ({ authCliente: { changePassword } }))

import { problemaNaSenhaNova, TrocarSenhaForm } from "./trocar-senha-form"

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
    expect(screen.getByRole("alert").textContent).toMatch(/pelo menos 8/)

    trocar("senha-gerada", "senha-escolhida", "outra-coisa")
    expect(screen.getByRole("alert").textContent).toBe("A confirmação não é igual à senha nova.")
    expect(changePassword).not.toHaveBeenCalled()
  })

  it("avisa quando a senha atual não confere", async () => {
    changePassword.mockResolvedValue({ data: null, error: { status: 400, message: "Invalid password" } })
    render(<TrocarSenhaForm />)
    trocar("errada-errada", "senha-escolhida")

    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("A senha atual não confere."))
  })
})

describe("problemaNaSenhaNova", () => {
  it("aceita a senha com 8 caracteres e confirmação igual", () => {
    expect(problemaNaSenhaNova("12345678", "12345678")).toBeNull()
  })
})
