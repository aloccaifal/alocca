import type { horario } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

import { VersionChanges } from "./version-changes"

afterEach(cleanup)

const mudanca = (tipo: horario.TipoDeMudanca, turma: string, disciplina: string, antes: string | null, depois: string | null): horario.MudancaDaVersao => ({
  tipo,
  turma: { id: 1, nome: turma },
  disciplina,
  antes,
  depois,
  aulaId: null,
})

const resultado: horario.ResultadoDaImportacao = {
  versao: 3,
  turmas: 2,
  mantidas: 10,
  encerradas: 1,
  novas: 2,
  inicio: "2026-08-10",
  pendencias: [{ turma: "914C Manhã", disciplina: "Física", dia: "Quarta", faixas: [1, 2], motivo: "aula_manual", aulaManualId: 9 }],
  mudancas: [
    mudanca("em_conflito", "911C Manhã", "Física", "Segunda, 1ª aula", "Terça, 2ª aula"),
    mudanca("alterada", "911C Manhã", "Química", "Quarta, 3ª aula", "Quinta, 3ª aula"),
    mudanca("incluida", "914C Manhã", "Artes", null, "Sexta, 1ª aula"),
    mudanca("removida", "914C Manhã", "Filosofia", "Sexta, 2ª aula", null),
  ],
  eventualidadesSemOcorrencia: [{ id: 5, data: "2026-09-02", turma: { id: 1, nome: "911C Manhã" }, descricao: "Troca de sala na data: Física, 1ª aula" }],
}

const desenhar = () =>
  render(
    <TooltipProvider>
      <VersionChanges resultado={resultado} />
    </TooltipProvider>,
  )

describe("VersionChanges", () => {
  it("conta as mudanças, os conflitos, as incluídas e as alteradas (com os conflitos)", () => {
    desenhar()
    expect(screen.getByText("mudanças nesta versão").previousSibling?.textContent).toBe("4")
    expect(screen.getByText("aulas em conflito").previousSibling?.textContent).toBe("1")
    expect(screen.getByText("aulas incluídas").previousSibling?.textContent).toBe("1")
    expect(screen.getByText("aulas alteradas").previousSibling?.textContent).toBe("2")
  })

  it("lista cada mudança com o antes e o depois, e filtra pelo tipo e pela busca", () => {
    desenhar()
    const linha = screen.getByRole("row", { name: /Química/ })
    expect(within(linha).getByText("Alterada")).toBeTruthy()
    expect(within(linha).getByText("Quarta, 3ª aula")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /^Removida/ }))
    expect(screen.getAllByRole("row")).toHaveLength(2)
    fireEvent.click(screen.getByRole("button", { name: /^Todas/ }))
    fireEvent.change(screen.getByLabelText("Buscar turma ou disciplina"), { target: { value: "914c" } })
    expect(screen.getAllByRole("row")).toHaveLength(3)
  })

  it("diz o que não entrou e as eventualidades que ficam sem ocorrência", () => {
    desenhar()
    expect(screen.getByText("1 aula do arquivo não entra.")).toBeTruthy()
    expect(screen.getByText(/914C Manhã · Física · Quarta 1ª–2ª/)).toBeTruthy()
    expect(screen.getByText(/Troca de sala na data: Física, 1ª aula/)).toBeTruthy()
  })
})
