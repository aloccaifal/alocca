import type { mapa } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { VersoesTela } from "./versions-screen"

afterEach(cleanup)

const mudanca = (sala: string, turno: string, antes: string | null, depois: string | null): mapa.MudancaDoMapa => ({
  sala: { id: 1, codigo: sala },
  turno: { id: 1, nome: turno },
  antes,
  depois,
})

const versao = (numero: number, extra: Partial<mapa.VersaoDoMapa> = {}): mapa.VersaoDoMapa => ({
  id: numero,
  numero,
  divulgadaEm: `2026-0${numero}-05T12:00:00.000Z`,
  divulgadaPor: { id: 1, nome: "Marina Costa" },
  observacao: null,
  vigente: false,
  mudancas: [],
  ...extra,
})

const versoes = [
  versao(3, { vigente: true, observacao: "Enviada à D.E", mudancas: [mudanca("BPRI-1-07", "Manhã", "411C", "livre"), mudanca("BPRI-2-11", "Manhã", null, "411C")] }),
  versao(2, { mudancas: [mudanca("BPRI-1-24", "Manhã", "livre", "912C")] }),
  versao(1, { mudancas: [] }),
]

describe("VersoesTela", () => {
  it("lista as versões da mais recente, com a data e quem divulgou, e marca a vigente", () => {
    render(<VersoesTela versoes={versoes} />)
    expect(screen.getByRole("button", { name: "Versão 3" })).toBeTruthy()
    expect(screen.getAllByText("Marina Costa")).toHaveLength(3)
    expect(screen.getByText("05/03/2026")).toBeTruthy()
    expect(screen.getByText("vigente")).toBeTruthy()
  })

  it("abre na vigente, com as mudanças em relação à anterior e a observação", () => {
    render(<VersoesTela versoes={versoes} />)
    expect(screen.getByText("Mudanças da versão 3")).toBeTruthy()
    expect(screen.getByText("Comparada com a versão 2")).toBeTruthy()
    expect(screen.getByText("Enviada à D.E")).toBeTruthy()
    expect(screen.getByText("BPRI-1-07 · Manhã")).toBeTruthy()
    expect(screen.getByText("411C", { selector: "del" })).toBeTruthy()
  })

  it("a sala que entrou no mapa ou saiu dele aparece com o que falta", () => {
    render(<VersoesTela versoes={versoes} />)
    const linha = screen.getByText("BPRI-2-11 · Manhã").closest("tr") as HTMLElement
    expect(within(linha).getByText("fora do mapa")).toBeTruthy()
  })

  it("escolher outra versão mostra as mudanças dela", () => {
    render(<VersoesTela versoes={versoes} />)
    fireEvent.click(screen.getByRole("button", { name: "Versão 2" }))
    expect(screen.getByText("Mudanças da versão 2")).toBeTruthy()
    expect(screen.getByText("BPRI-1-24 · Manhã")).toBeTruthy()
  })

  it("a versão 1 é o ponto de partida, sem comparação", () => {
    render(<VersoesTela versoes={versoes} />)
    fireEvent.click(screen.getByRole("button", { name: "Versão 1" }))
    expect(screen.getByText("Primeira versão do semestre")).toBeTruthy()
    expect(screen.getByText("A versão 1 é o ponto de partida do semestre.")).toBeTruthy()
  })

  it("versão sem a cópia do mapa diz que não dá para comparar", () => {
    render(<VersoesTela versoes={[versao(2, { vigente: true, mudancas: null }), versao(1, { mudancas: null })]} />)
    expect(screen.getByText(/não tem a cópia do mapa/)).toBeTruthy()
  })

  it("sem versão nenhuma, diz que nada foi divulgado", () => {
    render(<VersoesTela versoes={[]} />)
    expect(screen.getByText("Nenhuma versão divulgada")).toBeTruthy()
  })

  it("com erro ao ler, mostra o motivo", () => {
    render(<VersoesTela versoes={[]} erroDeLeitura="Você não tem permissão para ver o Mapa de salas." />)
    expect(screen.getByText("Você não tem permissão para ver o Mapa de salas.")).toBeTruthy()
    expect(screen.queryByText("Nenhuma versão divulgada")).toBeNull()
  })
})
