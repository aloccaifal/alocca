import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { pendenciasDeExemplo, turmasDeExemplo } from "@/components/backlog/pendencias-de-exemplo"
import type { PendenciasDaTela } from "@/components/backlog/server-adapter"
import type { PainelDaInicio } from "@/components/home/home-data"

import { Greeting } from "./greeting"
import { Home } from "./home"

afterEach(() => {
  cleanup()
})

const doServidor: PendenciasDaTela = { pendencias: pendenciasDeExemplo, turmas: turmasDeExemplo }

const painelDoBanco: PainelDaInicio = {
  aviso: null,
  turmas: { total: 21, comSala: 18, acimaDaCapacidade: 1, sobraDeCadeiras: 2 },
  horario: { ultima: { numero: 2, em: "2026-03-03T13:00:00.000Z" } },
  vistoria: { feitas: 22, total: 25 },
  encaixes: { comSala: 0, total: 9 },
  mapa: {
    ultimaVersao: { numero: 3, divulgadaEm: "2026-03-02T12:00:00.000Z", divulgadaPor: "Marina Costa" },
    mudancas: [
      { sala: "BPRI-1-07", turno: "Manhã", antes: "411C", depois: "livre" },
      { sala: "BPRI-2-11", turno: "Manhã", antes: null, depois: "411C" },
    ],
  },
}

/** Sem argumento, as pendências do servidor; `undefined` é a leitura que ainda não chegou. */
const renderHome = (...args: [PendenciasDaTela | undefined] | []) =>
  render(
    <Home
      saudacao={<Greeting nome="Paulo Henrique Lima" />}
      pendencias={args.length ? args[0] : doServidor}
      painel={painelDoBanco}
    />,
  )

const renderComPainel = (painel: PainelDaInicio | undefined) =>
  render(<Home saudacao={<Greeting nome="Paulo Henrique Lima" />} pendencias={doServidor} painel={painel} />)

const hrefDe = (el: HTMLElement | null) =>
  el?.closest("a")?.getAttribute("href") ?? el?.getAttribute("href") ?? null

describe("Home", () => {
  it("greets by first name only", () => {
    renderHome()
    const h1 = screen.getByRole("heading", { level: 1 })
    expect(h1.textContent).toMatch(/^(Bom dia|Boa tarde|Boa noite), Paulo$/)
  })

  it("links Ver mapa de salas to the real map route", () => {
    renderHome()
    const link = screen.getByRole("link", { name: /Ver mapa de salas/ })
    expect(hrefDe(link)).toBe("/salas/mapa")
  })

  it("omits actions that have no route or backend yet", () => {
    renderHome()
    expect(
      screen.queryByRole("button", { name: /Marcar versão como divulgada/ }),
    ).toBeNull()
    expect(screen.queryByRole("link", { name: /^Versões$/ })).toBeNull()
  })

  it("shows the KPI values read from the database, with the suffix", () => {
    renderHome()
    expect(screen.getByText("18").textContent).toBe("18")
    expect(screen.getByText("de 21").textContent).toBe("de 21")
    expect(
      screen.getByText("turmas com sala de referência").textContent,
    ).toBe("turmas com sala de referência")
  })

  it("exposes progress as a real progressbar with the computed percentage", () => {
    renderHome()
    expect(
      screen.getByRole("progressbar", { name: "Vistoria das salas" }).getAttribute(
        "aria-valuenow",
      ),
    ).toBe("88")
    expect(
      screen.getByRole("progressbar", { name: "Aulas de encaixe" }).getAttribute(
        "aria-valuenow",
      ),
    ).toBe("0")
  })

  it("marks the old value of a map change as removed", () => {
    renderHome()
    const removidos = [...document.querySelectorAll("del")].map((d) => d.textContent)
    expect(removidos).toContain("411C")
    // A sala que não estava no mapa.
    expect(removidos).toContain("fora do mapa")
  })

  it("dates the map version and the schedule version from the database", () => {
    renderHome()
    expect(screen.getByText("Versão 3 divulgada em 02/03/2026 por Marina Costa")).toBeTruthy()
    expect(screen.getByText("2 mudanças ainda não divulgadas")).toBeTruthy()
    expect(screen.getByText("versão 2 · 03/03/2026")).toBeTruthy()
  })

  it("says the map is the same as the last version when nothing changed", () => {
    renderComPainel({ ...painelDoBanco, mapa: { ...painelDoBanco.mapa!, mudancas: [] } })
    expect(screen.getByText("O mapa está igual à versão 3.")).toBeTruthy()
    expect(document.querySelectorAll("del").length).toBe(0)
  })

  it("without a working semester, says where to make one and invents no number", () => {
    renderComPainel({
      aviso: "Nenhum semestre de trabalho. Em Semestres, torne um semestre o de trabalho.",
      turmas: null,
      horario: null,
      vistoria: null,
      encaixes: null,
      mapa: null,
    })
    expect(screen.getByText("Nenhum semestre de trabalho. Em Semestres, torne um semestre o de trabalho.")).toBeTruthy()
    const kpi = screen.getByText("turmas com sala de referência").parentElement!.parentElement!
    expect(kpi.textContent).toMatch(/^—turmas com sala de referência/)
    expect(screen.getByText("Não deu para ler o mapa.")).toBeTruthy()
  })

  it("waits for the database numbers without inventing them", () => {
    renderComPainel(undefined)
    expect(screen.getByText("Carregando a preparação…")).toBeTruthy()
    expect(screen.getByText("Carregando o mapa…")).toBeTruthy()
    expect(screen.queryByText("de 21")).toBeNull()
  })

  it("points each Resolver at the class that has the pendência", () => {
    renderHome()
    const resolvers = screen.getAllByText("Resolver").map((el) => hrefDe(el))
    expect(resolvers.length).toBe(5)
    resolvers.forEach((href) => expect(href).toMatch(/^\/alocacao\/turmas\/\d+-[a-z0-9-]+$/))
  })

  it("gives every explanation button an accessible name", () => {
    renderHome()
    expect(screen.getAllByRole("button", { name: /^O que é:/ }).length).toBe(4)
  })

  it("counts the pendências left out of the short list", () => {
    renderHome()
    const link = screen.getByRole("link", { name: /Ver as outras 6 pendências/ })
    expect(hrefDe(link)).toBe("/alocacao/pendencias")
  })

  it("counts the server pendências in the KPI, the reasons and Ver todas", () => {
    renderHome()
    const kpi = screen.getByText("pendências antes da divulgação").parentElement!.parentElement!
    expect(kpi.textContent).toMatch(/^11pendências antes da divulgação/)
    expect(screen.getByRole("link", { name: "Ver todas as 11" })).toBeTruthy()
    const motivo = (rotulo: string) =>
      [...document.querySelectorAll("li")].find((li) => li.textContent?.endsWith(rotulo))?.textContent
    expect(motivo("Aula sem sala")).toBe("6Aula sem sala")
    expect(motivo("Turma sem sala")).toBe("3Turma sem sala")
  })

  it("RF059: each number opens its list, already filtered", () => {
    renderHome()
    const card = (rotulo: string) => screen.getByRole("link", { name: rotulo })
    expect(hrefDe(card("turmas com sala de referência"))).toBe("/alocacao/turmas?situacao=com_sala")
    expect(hrefDe(card("pendências antes da divulgação"))).toBe("/alocacao/pendencias")
    expect(hrefDe(card("turmas acima da capacidade"))).toBe("/alocacao/turmas?situacao=acima_da_capacidade")
    expect(hrefDe(card("turmas com sobra de cadeiras"))).toBe("/alocacao/turmas?situacao=sobra_de_cadeiras")
    // As pendências por tipo levam à lista de pendências daquele tipo.
    expect(hrefDe(screen.getByRole("link", { name: "3 Turma sem sala" }))).toBe("/alocacao/pendencias?tipo=turma-sem-sala")
    expect(hrefDe(screen.getByRole("link", { name: "6 Aula sem sala" }))).toBe("/alocacao/pendencias?tipo=aula-sem-sala")
  })

  it("says why when the server could not give the pendências", () => {
    renderHome({ pendencias: [], turmas: [], erroDeLeitura: "Sem permissão para alocação." })
    expect(screen.getByText("Sem permissão para alocação.")).toBeTruthy()
    expect(screen.queryAllByText("Resolver")).toEqual([])
  })

  it("waits for the pendências without inventing a number", () => {
    renderHome(undefined)
    expect(screen.getByText("Carregando as pendências…")).toBeTruthy()
    expect(screen.queryByRole("link", { name: /Ver todas as \d/ })).toBeNull()
  })
})
