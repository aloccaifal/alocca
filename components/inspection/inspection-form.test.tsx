import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

import { salas } from "../allocation/rooms-data"
import {
  resetarCadastro,
  salasAtuais,
  salvarRascunhoVistoria,
} from "../registry/registry-store"

import { RoomInspection } from "./inspection-form"

afterEach(() => {
  cleanup()
  resetarCadastro()
})

const abrirSala = (codigo: string) =>
  render(
    <TooltipProvider>
      <RoomInspection slug={codigo} />
    </TooltipProvider>,
  )

const concluir = () => screen.getByRole("button", { name: "Concluir vistoria" })

const escrever = (rotulo: RegExp, valor: string) =>
  fireEvent.change(screen.getByRole("spinbutton", { name: rotulo }), { target: { value: valor } })

describe("RoomInspection", () => {
  it("says the room is not registered instead of opening an empty form", () => {
    abrirSala("BPRI-9-99")
    expect(document.body.textContent).toContain("não está cadastrada")
    expect(screen.queryByRole("button", { name: "Concluir vistoria" })).toBeNull()
  })

  it("keeps the inspection open until the chairs are counted", () => {
    abrirSala("BQUI-1-08")
    const botao = concluir() as HTMLButtonElement
    expect(botao.disabled).toBe(true)
    expect(botao.title).toContain("total de cadeiras")
  })

  it("writes the measured capacity into the room when the inspection concludes", () => {
    abrirSala("BPRI-1-03")
    escrever(/^Total presente$/, "34")
    escrever(/^Com problema$/, "4")
    expect(document.body.textContent).toContain("Capacidade considerada para alocação: 30")
    fireEvent.click(concluir())

    expect(salasAtuais().find((s) => s.codigo === "BPRI-1-03")!.cadeiras).toBe(30)
  })

  it("refuses more broken chairs than chairs present", () => {
    abrirSala("BPRI-1-03")
    escrever(/^Total presente$/, "20")
    escrever(/^Com problema$/, "22")
    expect(document.body.textContent).toContain("mais cadeiras com problema")
    expect((concluir() as HTMLButtonElement).disabled).toBe(true)
  })

  it("keeps the room out of the numbers while the count is only a draft", () => {
    abrirSala("BPRI-1-03")
    escrever(/^Total presente$/, "30")
    fireEvent.click(screen.getByRole("button", { name: "Salvar rascunho" }))

    expect(salasAtuais().find((s) => s.codigo === "BPRI-1-03")!.cadeiras).toBe(
      salas.find((s) => s.codigo === "BPRI-1-03")!.cadeiras,
    )
  })

  it("asks what broke when an item has a broken unit", () => {
    abrirSala("BPRI-1-11")
    escrever(/Projetor com problema/, "1")
    expect(screen.getByLabelText("Problema observado em projetor")).toBeTruthy()
  })

  it("refuses an item that adds up to more than what is present", () => {
    abrirSala("BPRI-1-11")
    escrever(/Total presente de Ar-condicionado/, "2")
    escrever(/Ar-condicionado com problema/, "3")
    expect(document.body.textContent).toContain("Corrija as quantidades destacadas")
    expect((concluir() as HTMLButtonElement).disabled).toBe(true)
  })

  it("starts from the count that was left in the draft", () => {
    salvarRascunhoVistoria("BPRI-1-11", {
      cadeirasTotal: 36,
      cadeirasProblema: 2,
      observacoes: "duas cadeiras sem encosto",
      itens: {},
    })
    abrirSala("BPRI-1-11")
    expect((screen.getByLabelText("Total presente") as HTMLInputElement).value).toBe("36")
    expect((screen.getByLabelText("Observações") as HTMLTextAreaElement).value).toBe(
      "duas cadeiras sem encosto",
    )
    expect(document.body.textContent).toContain("Rascunho salvo em")
  })
})
