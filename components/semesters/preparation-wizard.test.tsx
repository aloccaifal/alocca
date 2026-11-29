import type { semestres } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const push = vi.fn()
const replace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace, prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/preparacao/semestres/2026.2/preparar",
}))

import { PreparationWizard } from "./preparation-wizard"

afterEach(() => {
  cleanup()
  push.mockClear()
})

const destino = { id: 2, codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18", anoLetivo: "2026.1/2026.2" }

const registro = (chave: string, grupo: semestres.GrupoDaHeranca, descricao: string, extra: Partial<semestres.RegistroHerdavel> = {}): semestres.RegistroHerdavel => ({
  chave,
  grupo,
  descricao,
  motivo: null,
  aviso: null,
  ...extra,
})

const previa: semestres.PreviaDaHeranca = {
  origem: { id: 1, codigo: "2026.1" },
  origens: [{ id: 1, codigo: "2026.1" }],
  destino: { id: 2, codigo: "2026.2" },
  registros: [
    registro("sala:7", "salas_de_referencia", "912C · Manhã → BPRI-1-03", { aviso: "A sala tem 30 cadeiras e a turma, 35 alunos." }),
    registro("uso_fixo:1", "usos_fixos", "BPRI-1-21 · Manhã · Reunião"),
    registro("uso_fixo:2", "usos_fixos", "BINF-1-02 · Tarde · Monitoria", { motivo: "Sala desativada ou ausente do cadastro." }),
    registro("vistoria:4", "vistorias", "BPRI-1-03 · 30 cadeiras · vistoria de 10/03/2026"),
  ],
}

const ok = <T,>(dados: T) => ({ ok: true as const, dados })

function desenhar(props: Partial<React.ComponentProps<typeof PreparationWizard>> = {}) {
  const acoes = {
    alterar: vi.fn(async () => ok({} as semestres.SemestreDaLista)),
    herdar: vi.fn(async () => ok({ gravados: { salas_de_referencia: 1, usos_fixos: 1, destinacoes: 0, vistorias: 1 }, recusas: [] })),
  }
  render(<PreparationWizard destino={destino} previa={previa} acoes={acoes} {...props} />)
  return acoes
}

const avancar = () => fireEvent.click(screen.getByRole("button", { name: "Avançar" }))

describe("PreparationWizard", () => {
  it("com mais de um semestre anterior, deixa escolher de qual herdar", () => {
    desenhar({ previa: { ...previa, origens: [{ id: 1, codigo: "2026.1" }, { id: 9, codigo: "2025.2" }] } })
    fireEvent.change(screen.getByLabelText("Herdar de"), { target: { value: "9" } })
    expect(replace).toHaveBeenCalledWith("?origem=9", { scroll: false })
  })

  it("passo 1: mostra o semestre anterior e o em preparação, as datas e o ano letivo", () => {
    desenhar()
    const passos = screen.getByRole("list", { name: "Etapas" })
    expect(within(passos).getAllByRole("listitem").map((l) => l.textContent)).toEqual(["1Dados do semestre", "2Dados a herdar", "3Revisão"])
    expect(screen.getByText("Herda de").nextSibling?.textContent).toBe("2026.1")
    // Com um anterior só, não há o que escolher.
    expect(screen.queryByLabelText("Herdar de")).toBeNull()
    expect(screen.getByText("Semestre em preparação").nextSibling?.textContent).toBe("2026.2")
    expect((screen.getByLabelText("Início") as HTMLInputElement).value).toBe("2026-08-03")
    expect((screen.getByLabelText("Término") as HTMLInputElement).value).toBe("2026-12-18")
    expect(screen.getByText("2026.1/2026.2")).toBeTruthy()
    expect(screen.getByText("Passo 1 de 3")).toBeTruthy()
  })

  it("datas com o término antes do início não avançam", () => {
    desenhar()
    fireEvent.change(screen.getByLabelText("Término"), { target: { value: "2026-07-01" } })
    avancar()
    expect(screen.getByText("Confira o início e o término do semestre.")).toBeTruthy()
    expect(screen.getByText("Passo 1 de 3")).toBeTruthy()
  })

  it("passo 2: as categorias com a contagem, e tudo marcado de início", () => {
    desenhar()
    avancar()
    const usos = screen.getByRole("button", { name: /Usos fixos não letivos/ })
    expect(usos.textContent).toContain("2 de 2")
    fireEvent.click(usos)
    expect(usos.getAttribute("aria-pressed")).toBe("true")
    expect((screen.getByRole("checkbox", { name: "BPRI-1-21 · Manhã · Reunião" }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText("4 selecionados")).toBeTruthy()
  })

  it("desmarcar um registro e usar 'Selecionar todos' acompanham a contagem", () => {
    desenhar()
    avancar()
    fireEvent.click(screen.getByRole("button", { name: /Usos fixos não letivos/ }))
    fireEvent.click(screen.getByRole("checkbox", { name: "BPRI-1-21 · Manhã · Reunião" }))
    expect(screen.getByRole("button", { name: /Usos fixos não letivos/ }).textContent).toContain("1 de 2")
    expect(screen.getByText("3 selecionados")).toBeTruthy()
    const todos = screen.getByRole("checkbox", { name: "Selecionar todos desta categoria" }) as HTMLInputElement
    expect(todos.checked).toBe(false)
    fireEvent.click(todos)
    expect(screen.getByRole("button", { name: /Usos fixos não letivos/ }).textContent).toContain("2 de 2")
  })

  it("as salas de referência do técnico continuam sem marcar: só aparecem, com o aviso", () => {
    desenhar()
    avancar()
    fireEvent.click(screen.getByRole("button", { name: /Salas de referência do técnico/ }))
    expect(screen.getByText(/continuam em 2026.2 sem precisar marcar/)).toBeTruthy()
    expect(screen.getByText("912C · Manhã → BPRI-1-03")).toBeTruthy()
    expect(screen.queryByRole("checkbox", { name: "912C · Manhã → BPRI-1-03" })).toBeNull()
  })

  it("passo 3: as pendências com o motivo, as datas e os registros a herdar", () => {
    desenhar()
    avancar()
    avancar()
    expect(screen.getByRole("heading", { name: "Pendências (1)" })).toBeTruthy()
    expect(screen.getByText("BINF-1-02 · Tarde · Monitoria")).toBeTruthy()
    expect(screen.getByText("Sala desativada ou ausente do cadastro.")).toBeTruthy()
    expect(screen.getByText("03/08/2026 a 18/12/2026")).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Registros a herdar (3)" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Confirmar preparação" })).toBeTruthy()
  })

  it("confirmar grava as datas mudadas e herda os escolhidos que podem entrar, com os avisos vistos, e volta a Semestres", async () => {
    const acoes = desenhar()
    fireEvent.change(screen.getByLabelText("Início"), { target: { value: "2026-08-10" } })
    avancar()
    avancar()
    fireEvent.click(screen.getByRole("button", { name: "Confirmar preparação" }))
    await waitFor(() => expect(push).toHaveBeenCalledWith("/preparacao/semestres"))
    expect(acoes.alterar).toHaveBeenCalledWith({ id: 2, inicio: "2026-08-10", fim: "2026-12-18" })
    expect(acoes.herdar).toHaveBeenCalledWith({
      semestreId: 2,
      origemId: 1,
      escolhidos: ["sala:7", "uso_fixo:1", "vistoria:4"],
      avisosVistos: { "sala:7": "A sala tem 30 cadeiras e a turma, 35 alunos." },
    })
  })

  it("sem mudar as datas, não as grava; a recusa da herança fica na tela", async () => {
    const acoes = desenhar()
    acoes.herdar.mockResolvedValueOnce({ ok: false, motivo: "O 2026.2 deixou de estar em preparação." } as never)
    avancar()
    avancar()
    fireEvent.click(screen.getByRole("button", { name: "Confirmar preparação" }))
    expect(await screen.findByText("O 2026.2 deixou de estar em preparação.")).toBeTruthy()
    expect(acoes.alterar).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it("Voltar volta um passo, e Cancelar leva a Semestres", () => {
    desenhar()
    avancar()
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }))
    expect(screen.getByText("Passo 1 de 3")).toBeTruthy()
    expect(screen.getByRole("link", { name: "Cancelar" }).getAttribute("href")).toBe("/preparacao/semestres")
  })
})
