import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { criarBloco, cursosAtuais, resetarCadastro } from "../registry/registry-store"
import { MissingCourseForm } from "./missing-course-form"

function renderForm(props: Partial<Parameters<typeof MissingCourseForm>[0]> = {}) {
  const onCreated = vi.fn()
  const onCancel = vi.fn()
  render(
    <MissingCourseForm
      courseInPdf="ELETROTÉNICA"
      pdfLevel={null}
      onCreated={onCreated}
      onCancel={onCancel}
      {...props}
    />,
  )
  return { onCreated, onCancel }
}

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const selector = (label: string) => screen.getByLabelText(label) as HTMLSelectElement

describe("FormCursoFaltante", () => {
  afterEach(() => {
    cleanup()
    resetarCadastro()
  })

  it("pré-preenche a sigla sugerida e o nome como o PDF escreveu", () => {
    renderForm()
    expect(field("Sigla").value).toBe("ELETROTE")
    expect(field("Nome").value).toBe("ELETROTÉNICA")
  })

  it("pré-seleciona o nível que o título do PDF dizia", () => {
    renderForm({ pdfLevel: "Superior" })
    expect(selector("Nível").value).toBe("Superior")
  })

  it("sem nível no título, exige que a pessoa escolha antes de cadastrar", () => {
    const { onCreated } = renderForm()
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))
    expect(screen.getByText(/escolha o nível/i)).toBeTruthy()
    expect(onCreated).not.toHaveBeenCalled()
    expect(cursosAtuais().some((c) => c.sigla === "ELETROTE")).toBe(false)
  })

  it("cadastra o curso e reporta a sigla criada", () => {
    const { onCreated } = renderForm({ pdfLevel: "Técnico integrado" })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))
    expect(onCreated).toHaveBeenCalledWith("ELETROTE")
    expect(cursosAtuais().some((c) => c.sigla === "ELETROTE" && c.nome === "ELETROTÉNICA")).toBe(true)
  })

  it("mostra a recusa do cadastro no próprio formulário, em vez de sumir com ela", () => {
    // ELE já vem do cadastro semeado: é o caminho real de sigla repetida.
    renderForm({ pdfLevel: "Técnico integrado" })
    fireEvent.change(field("Sigla"), { target: { value: "ELE" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))
    expect(screen.getByText(/Já existe o curso com a sigla ELE/)).toBeTruthy()
    expect(cursosAtuais().filter((c) => c.sigla === "ELE")).toHaveLength(1)
  })

  it("aceita a sigla corrigida pela pessoa, não só a sugestão", () => {
    const { onCreated } = renderForm({ pdfLevel: "Técnico integrado" })
    fireEvent.change(field("Sigla"), { target: { value: "ELETRO" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))
    expect(onCreated).toHaveBeenCalledWith("ELETRO")
  })

  it("cancelar devolve sem cadastrar nada", () => {
    const { onCancel, onCreated } = renderForm()
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(onCancel).toHaveBeenCalled()
    expect(onCreated).not.toHaveBeenCalled()
  })

  it("bloco é opcional e vem dos blocos cadastrados", () => {
    criarBloco({ sigla: "LAB", nome: "Bloco A" })
    renderForm({ pdfLevel: "Técnico integrado" })
    const block = selector("Bloco")
    expect(block.value).toBe("")
    fireEvent.change(block, { target: { value: "LAB" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))
    expect(cursosAtuais().find((c) => c.sigla === "ELETROTE")?.bloco).toBe("LAB")
  })

  it("sigla inválida fica no formulário com o motivo do cadastro", async () => {
    renderForm()
    fireEvent.change(field("Sigla"), { target: { value: "E" } })
    fireEvent.change(selector("Nível"), { target: { value: "PROEJA" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))
    await waitFor(() => expect(screen.getByText(/sigla deve ter de 2 a 8/i)).toBeTruthy())
  })
})
