import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { registrarPendenciasDaImportacao } from "@/components/backlog/store"
import type { ResumoDoMapa } from "@/components/room-map/map-view"
import type { Resultado } from "@/lib/server/resultado"

import { AvisoVersaoMapa, MarcarVersaoButton } from "./mark-version-button"

afterEach(() => {
  cleanup()
  registrarPendenciasDaImportacao([])
})

const resumo = (parcial: Partial<ResumoDoMapa> = {}): ResumoDoMapa => ({ versaoAtual: 3, mudancas: 4, situacao: "com_mudancas", ...parcial })
const divulgar = () => vi.fn<(observacao: string) => Promise<Resultado<unknown>>>(async () => ({ ok: true, dados: {} }))

const abrir = () => fireEvent.click(screen.getByRole("button", { name: "Marcar versão como divulgada" }))

describe("MarcarVersaoButton", () => {
  it("avisa das pendências que o servidor contou", () => {
    render(<MarcarVersaoButton totalDePendencias={2} resumo={resumo()} divulgar={divulgar()} />)
    abrir()
    expect(screen.getByText("Ainda há 2 pendências.")).toBeTruthy()
  })

  it("soma as aulas do PDF que a última importação deixou de fora", () => {
    render(<MarcarVersaoButton totalDePendencias={0} resumo={resumo()} divulgar={divulgar()} />)
    act(() =>
      registrarPendenciasDaImportacao([
        { turma: "211C Manhã", disciplina: "Desenho", dia: "Segunda", faixas: [1, 2], motivo: "aula_manual", aulaManualId: 3 },
      ]),
    )
    abrir()
    expect(screen.getByText("Ainda há 1 pendência.")).toBeTruthy()
  })

  it("sem a contagem do servidor (chegando ou com falha), não diz que está tudo certo", () => {
    render(<MarcarVersaoButton resumo={resumo()} divulgar={divulgar()} />)
    abrir()
    expect(screen.getByText(/Não deu para contar as pendências/)).toBeTruthy()
    expect(screen.queryByText(/Ainda há/)).toBeNull()
  })

  it("sem pendências, não avisa", () => {
    render(<MarcarVersaoButton totalDePendencias={0} resumo={resumo()} divulgar={divulgar()} />)
    abrir()
    expect(screen.queryByText(/Ainda há/)).toBeNull()
  })

  it("diz a versão que nasce e quantas mudanças tem desde a anterior", () => {
    render(<MarcarVersaoButton totalDePendencias={0} resumo={resumo({ versaoAtual: 3, mudancas: 4 })} divulgar={divulgar()} />)
    abrir()
    expect(screen.getByRole("heading", { name: "Marcar a versão 4 como divulgada" })).toBeTruthy()
    expect(screen.getByText("Mudanças desde a versão 3")).toBeTruthy()
    expect(screen.getByText("4")).toBeTruthy()
  })

  it("a primeira versão do semestre é a 1", () => {
    render(<MarcarVersaoButton totalDePendencias={0} resumo={resumo({ versaoAtual: null, mudancas: null, situacao: "sem_versao" })} divulgar={divulgar()} />)
    abrir()
    expect(screen.getByRole("heading", { name: "Marcar a versão 1 como divulgada" })).toBeTruthy()
  })

  it("divulga com a observação e fecha", async () => {
    const acao = divulgar()
    render(<MarcarVersaoButton totalDePendencias={0} resumo={resumo()} divulgar={acao} />)
    abrir()
    fireEvent.change(screen.getByLabelText(/Observação para a versão/), { target: { value: "Enviada à D.E" } })
    fireEvent.click(screen.getByRole("button", { name: "Marcar versão 4 como divulgada" }))
    await waitFor(() => expect(acao).toHaveBeenCalledWith("Enviada à D.E"))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("o mapa igual à última versão não tem o que divulgar: o botão de confirmar fica desativado", () => {
    render(<MarcarVersaoButton totalDePendencias={0} resumo={resumo({ mudancas: 0, situacao: "igual_a_ultima" })} divulgar={divulgar()} />)
    abrir()
    expect(screen.getByText(/igual à versão 3/)).toBeTruthy()
    expect((screen.getByRole("button", { name: /Marcar versão 4 como divulgada/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("a recusa do serviço fica no diálogo, que não fecha", async () => {
    const acao = vi.fn<(observacao: string) => Promise<Resultado<unknown>>>(async () => ({ ok: false, motivo: "O mapa está igual à versão 3: não há mudança para divulgar.", regra: "RN42" }))
    render(<MarcarVersaoButton totalDePendencias={0} resumo={resumo()} divulgar={acao} />)
    abrir()
    fireEvent.click(screen.getByRole("button", { name: "Marcar versão 4 como divulgada" }))
    expect(await within(screen.getByRole("dialog")).findByText(/não há mudança para divulgar/)).toBeTruthy()
    expect(screen.getByRole("dialog")).toBeTruthy()
  })

  it("ação que não responde mostra a falha", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const acao = vi.fn<(observacao: string) => Promise<Resultado<unknown>>>(() => Promise.reject(new Error("sem rede")))
    render(<MarcarVersaoButton totalDePendencias={0} resumo={resumo()} divulgar={acao} />)
    abrir()
    fireEvent.click(screen.getByRole("button", { name: "Marcar versão 4 como divulgada" }))
    expect(await screen.findByText("Falha ao gravar no banco.")).toBeTruthy()
  })
})

describe("MarcarVersaoButton: diálogo reaberto", () => {
  it("a divulgação que termina depois de cancelar e reabrir não fecha o diálogo novo nem apaga a observação", async () => {
    let terminar: (r: Resultado<unknown>) => void = () => {}
    const acao = vi.fn<(observacao: string) => Promise<Resultado<unknown>>>(() => new Promise((resolve) => (terminar = resolve)))
    render(<MarcarVersaoButton totalDePendencias={0} resumo={resumo()} divulgar={acao} />)
    abrir()
    fireEvent.click(screen.getByRole("button", { name: "Marcar versão 4 como divulgada" }))
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    abrir()
    fireEvent.change(screen.getByLabelText(/Observação para a versão/), { target: { value: "Observação nova" } })
    await act(async () => terminar({ ok: true, dados: {} }))
    expect(screen.getByRole("dialog")).toBeTruthy()
    expect((screen.getByLabelText(/Observação para a versão/) as HTMLInputElement).value).toBe("Observação nova")
  })
})

describe("AvisoVersaoMapa", () => {
  it("com mudanças desde a última versão, avisa quantas e de qual versão", () => {
    render(<AvisoVersaoMapa resumo={resumo({ mudancas: 2 })} />)
    expect(screen.getByRole("status").textContent).toContain("2 mudanças desde a versão 3 ainda não divulgadas")
  })

  it("com uma mudança, fala no singular", () => {
    render(<AvisoVersaoMapa resumo={resumo({ mudancas: 1 })} />)
    expect(screen.getByRole("status").textContent).toContain("1 mudança desde a versão 3 ainda não divulgada")
  })

  it("sem versão divulgada, diz que o mapa ainda não foi divulgado", () => {
    render(<AvisoVersaoMapa resumo={resumo({ versaoAtual: null, mudancas: null, situacao: "sem_versao" })} />)
    expect(screen.getByRole("status").textContent).toContain("ainda não foi divulgado")
  })

  it("mapa em dia ou sem resumo: não mostra nada", () => {
    render(<AvisoVersaoMapa resumo={resumo({ mudancas: 0, situacao: "igual_a_ultima" })} />)
    expect(screen.queryByRole("status")).toBeNull()
    cleanup()
    render(<AvisoVersaoMapa />)
    expect(screen.queryByRole("status")).toBeNull()
  })
})
