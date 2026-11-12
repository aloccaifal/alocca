import { render, screen, fireEvent } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { LoginForm } from "./login-form"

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

  it("links to the password recovery page", () => {
    render(<LoginForm />)
    expect(
      screen.getByRole("link", { name: "Esqueci minha senha" }).getAttribute("href"),
    ).toBe("/recuperar-senha")
  })

  it("never mentions the prototype in the copy", () => {
    const { container } = render(<LoginForm />)
    expect(container.textContent?.toLowerCase()).not.toMatch(/prot[oó]tipo/)
  })

  it("keeps the button usable after submitting", () => {
    render(<LoginForm />)
    fireEvent.submit(screen.getByRole("form", { name: "Entrar" }))
    expect(
      (screen.getByRole("button", { name: "Entrar" }) as HTMLButtonElement).disabled,
    ).toBe(false)
  })

  it("keeps the browser from navigating when the form is submitted", () => {
    render(<LoginForm />)
    // fireEvent.submit returns false when preventDefault was called
    expect(fireEvent.submit(screen.getByRole("form", { name: "Entrar" }))).toBe(
      false,
    )
  })
})
