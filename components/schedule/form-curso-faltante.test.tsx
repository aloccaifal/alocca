import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { criarBloco, cursosAtuais, resetarCadastro } from "../registry/registry-store"
import { FormCursoFaltante } from "./form-curso-faltante"

function abrir(props: Partial<Parameters<typeof FormCursoFaltante>[0]> = {}) {
  const onCriado = vi.fn()
  const onCancelar = vi.fn()
  render(
    <FormCursoFaltante
      cursoNoPdf="ELETROTÉNICA"
      nivelDoPdf={null}
      onCriado={onCriado}
      onCancelar={onCancelar}
      {...props}
    />,
  )
  return { onCriado, onCancelar }
}

const campo = (rotulo: string) => screen.getByLabelText(rotulo) as HTMLInputElement
const seletor = (rotulo: string) => screen.getByLabelText(rotulo) as HTMLSelectElement

describe("FormCursoFaltante", () => {
  afterEach(() => {
    cleanup()
    resetarCadastro()
  })

  it("pré-preenche a sigla sugerida e o nome como o PDF escreveu", () => {
    abrir()
    expect(campo("Sigla").value).toBe("ELETROTE")
    expect(campo("Nome").value).toBe("ELETROTÉNICA")
  })

  it("pré-seleciona o nível que o título do PDF dizia", () => {
    abrir({ nivelDoPdf: "Superior" })
    expect(seletor("Nível").value).toBe("Superior")
  })

  it("sem nível no título, exige que a pessoa escolha antes de cadastrar", () => {
    const { onCriado } = abrir()
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))
    expect(screen.getByText(/escolha o nível/i)).toBeTruthy()
    expect(onCriado).not.toHaveBeenCalled()
    expect(cursosAtuais().some((c) => c.sigla === "ELETROTE")).toBe(false)
  })

  it("cadastra o curso e reporta a sigla criada", () => {
    const { onCriado } = abrir({ nivelDoPdf: "Técnico integrado" })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))
    expect(onCriado).toHaveBeenCalledWith("ELETROTE")
    expect(cursosAtuais().some((c) => c.sigla === "ELETROTE" && c.nome === "ELETROTÉNICA")).toBe(true)
  })

  it("mostra a recusa do cadastro no próprio formulário, em vez de sumir com ela", () => {
    // ELE já vem do cadastro semeado: é o caminho real de sigla repetida.
    abrir({ nivelDoPdf: "Técnico integrado" })
    fireEvent.change(campo("Sigla"), { target: { value: "ELE" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))
    expect(screen.getByText(/Já existe o curso com a sigla ELE/)).toBeTruthy()
    expect(cursosAtuais().filter((c) => c.sigla === "ELE")).toHaveLength(1)
  })

  it("aceita a sigla corrigida pela pessoa, não só a sugestão", () => {
    const { onCriado } = abrir({ nivelDoPdf: "Técnico integrado" })
    fireEvent.change(campo("Sigla"), { target: { value: "ELETRO" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))
    expect(onCriado).toHaveBeenCalledWith("ELETRO")
  })

  it("cancelar devolve sem cadastrar nada", () => {
    const { onCancelar, onCriado } = abrir()
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(onCancelar).toHaveBeenCalled()
    expect(onCriado).not.toHaveBeenCalled()
  })

  it("bloco é opcional e vem dos blocos cadastrados", () => {
    criarBloco({ sigla: "LAB", nome: "Bloco A" })
    abrir({ nivelDoPdf: "Técnico integrado" })
    const bloco = seletor("Bloco")
    expect(bloco.value).toBe("")
    fireEvent.change(bloco, { target: { value: "LAB" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))
    expect(cursosAtuais().find((c) => c.sigla === "ELETROTE")?.bloco).toBe("LAB")
  })

  it("sigla inválida fica no formulário com o motivo do cadastro", async () => {
    abrir()
    fireEvent.change(campo("Sigla"), { target: { value: "E" } })
    fireEvent.change(seletor("Nível"), { target: { value: "PROEJA" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))
    await waitFor(() => expect(screen.getByText(/sigla deve ter de 2 a 8/i)).toBeTruthy())
  })
})
