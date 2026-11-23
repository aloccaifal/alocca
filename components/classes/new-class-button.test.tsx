import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

const push = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))

import { NovaTurmaButton } from "./new-class-button"

afterEach(() => {
  cleanup()
  push.mockReset()
})

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})

const cursos = [{ id: 7, sigla: "DS", nome: "Desenvolvimento de Sistemas" }]
const turnos = [
  { id: 1, nome: "Manhã" },
  { id: 2, nome: "Tarde" },
]

function abrir(incluir: Parameters<typeof NovaTurmaButton>[0]["incluir"]) {
  render(<NovaTurmaButton cursos={cursos} turnos={turnos} incluir={incluir} />)
  fireEvent.click(screen.getByRole("button", { name: /Incluir turma/ }))
  fireEvent.change(screen.getByLabelText(/Nome/), { target: { value: "914C Manhã" } })
  fireEvent.click(screen.getByRole("combobox", { name: /Curso/ }))
  fireEvent.click(screen.getByRole("option", { name: "Desenvolvimento de Sistemas" }))
  fireEvent.click(screen.getByRole("combobox", { name: /Turno/ }))
  fireEvent.click(screen.getByRole("option", { name: "Tarde" }))
}

const salvar = () => fireEvent.click(screen.getAllByRole("button", { name: "Incluir turma" }).at(-1)!)

describe("NovaTurmaButton", () => {
  it("cria pelo serviço e leva à turma criada", async () => {
    const incluir = vi.fn(async () => ({ ok: true as const, dados: { href: "/alocacao/turmas/40-914c-tarde" } }))
    abrir(incluir)
    salvar()
    await waitFor(() => expect(push).toHaveBeenCalledWith("/alocacao/turmas/40-914c-tarde"))
    expect(incluir).toHaveBeenCalledWith({
      cursoId: 7,
      turnoId: 2,
      nome: "914C Manhã",
      deIngresso: false,
      vagasOfertadas: null,
      reoferta: false,
    })
  })

  it("mostra o motivo da recusa e não navega", async () => {
    abrir(async () => ({ ok: false as const, motivo: "Já existe uma turma com este nome." }))
    salvar()
    expect(await screen.findByText("Já existe uma turma com este nome.")).toBeTruthy()
    expect(push).not.toHaveBeenCalled()
  })
})
