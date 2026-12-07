import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { type AlterarLimiteDaSobra, LimiteDaSobra } from "./spare-seats-limit"

afterEach(cleanup)

const gravado = (percentual: number) => ({ ok: true as const, dados: { percentual } })

function desenhar({ percentual = 50, podeAlterar = true, alterar = vi.fn<AlterarLimiteDaSobra>(async (e) => gravado(e.percentual)) } = {}) {
  render(<LimiteDaSobra percentual={percentual} podeAlterar={podeAlterar} alterar={alterar} />)
  return alterar
}

const campo = () => screen.getByLabelText("Percentual da capacidade")

describe("LimiteDaSobra (RF052)", () => {
  it("quem altera a alocação muda o percentual da configuração, e o diálogo fecha", async () => {
    const alterar = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Limite da sobra de cadeiras: 50%" }))
    expect((campo() as HTMLInputElement).value).toBe("50")
    fireEvent.change(campo(), { target: { value: "30" } })
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }))
    await waitFor(() => expect(alterar).toHaveBeenCalledWith({ percentual: 30 }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("com 50%, a turma de 20 alunos numa sala de 60 cadeiras tem sobra de cadeiras: o exemplo diz até 29", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: /Limite da sobra/ }))
    expect(screen.getByText("Com 50%, a turma de até 29 alunos numa sala de 60 cadeiras tem sobra de cadeiras.")).toBeTruthy()
    fireEvent.change(campo(), { target: { value: "30" } })
    expect(screen.getByText("Com 30%, a turma de até 17 alunos numa sala de 60 cadeiras tem sobra de cadeiras.")).toBeTruthy()
  })

  it("fora de 10 a 90, ou com número quebrado, não salva", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: /Limite da sobra/ }))
    for (const valor of ["9", "91", "33.5", ""]) {
      fireEvent.change(campo(), { target: { value: valor } })
      expect(screen.getByText("Use um número inteiro de 10 a 90.")).toBeTruthy()
      expect(screen.getByRole("button", { name: "Salvar" }).hasAttribute("disabled")).toBe(true)
    }
  })

  it("a recusa do serviço fica no diálogo", async () => {
    const alterar = vi.fn<AlterarLimiteDaSobra>(async () => ({ ok: false, motivo: "Você não tem permissão para alterar a alocação." }))
    desenhar({ alterar })
    fireEvent.click(screen.getByRole("button", { name: /Limite da sobra/ }))
    fireEvent.change(campo(), { target: { value: "40" } })
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }))
    expect(await screen.findByText("Você não tem permissão para alterar a alocação.")).toBeTruthy()
    expect(screen.getByRole("dialog")).toBeTruthy()
  })

  it("quem só consulta vê o percentual, sem o botão de alterar", () => {
    desenhar({ percentual: 40, podeAlterar: false })
    expect(screen.getByText("Sobra de cadeiras: abaixo de 40% da capacidade")).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
  })
})
