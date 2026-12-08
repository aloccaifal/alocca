import type { cadastros } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

import type { AcoesDeSalas } from "./acoes-de-salas"
import { RoomsTab } from "./rooms-tab"

afterEach(cleanup)

const bloco = (extra: Partial<cadastros.BlocoDaLista> = {}): cadastros.BlocoDaLista => ({
  id: 7,
  sigla: "BXYZ",
  nome: "Bloco XYZ",
  salas: 1,
  ...extra,
})

const sala = (codigo: string, extra: Partial<cadastros.SalaDaLista> = {}): cadastros.SalaDaLista => ({
  id: 11,
  codigo,
  bloco: { id: 7, sigla: "BXYZ", nome: "Bloco XYZ" },
  andar: 1,
  tipo: "convencional",
  nomeNoHorario: null,
  situacao: "ativa",
  indisponibilidade: null,
  capacidade: 30,
  defeitos: [],
  ultimaVistoria: null,
  ...extra,
})

const acoesFalsas = (): AcoesDeSalas => ({
  incluirSala: vi.fn(async () => ({ ok: true as const, dados: sala("BXYZ-T-01") })),
  alterarSala: vi.fn(async () => ({ ok: true as const, dados: sala("BXYZ-1-01") })),
  desativarSala: vi.fn(async () => ({ ok: true as const, dados: sala("BXYZ-1-01") })),
  reativarSala: vi.fn(async () => ({ ok: true as const, dados: sala("BXYZ-1-01") })),
  incluirBloco: vi.fn(async () => ({ ok: true as const, dados: bloco() })),
  renomearBloco: vi.fn(async () => ({ ok: true as const, dados: bloco() })),
  excluirBloco: vi.fn(async () => ({ ok: true as const, dados: undefined })),
  marcarIndisponibilidade: vi.fn(async () => ({ ok: true as const, dados: sala("BXYZ-1-01") })),
  encerrarIndisponibilidade: vi.fn(async () => ({ ok: true as const, dados: sala("BXYZ-1-01") })),
  previaDaIndisponibilidade: vi.fn(async () => ({ ok: true as const, dados: { itens: [] } })),
  vistoriasDaSala: vi.fn(async () => ({ ok: true as const, dados: { itens: [], total: 0, pagina: 1, porPagina: 100 } })),
  historicoDaSala: vi.fn(async () => ({ ok: true as const, dados: { itens: [], total: 0, pagina: 1, porPagina: 20 } })),
})

const periodo = { inicio: "2026-02-09", fim: "2026-07-10", hoje: "2026-05-04" }

const desenhar = (salas: cadastros.SalaDaLista[], acoes = acoesFalsas(), semestre = periodo) => {
  render(
    <TooltipProvider>
      <RoomsTab salas={salas} blocos={[bloco()]} acoes={acoes} periodo={semestre} />
    </TooltipProvider>,
  )
  return acoes
}

describe("RoomsTab", () => {
  it("lista as salas recebidas, não as do fixture", () => {
    desenhar([sala("BXYZ-1-01")])
    expect(screen.getByText("BXYZ-1-01")).toBeTruthy()
    expect(screen.queryByText("BPRI-1-24")).toBeNull()
  })

  it("Nova sala chama incluirSala com bloco, andar e número", async () => {
    const acoes = desenhar([sala("BXYZ-1-01")])
    fireEvent.click(screen.getByRole("button", { name: /Nova sala/ }))
    fireEvent.change(screen.getByLabelText("Número"), { target: { value: "01" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar sala" }))
    await waitFor(() => expect(acoes.incluirSala).toHaveBeenCalledWith({ blocoId: 7, andar: 0, numero: "01", tipo: "convencional" }))
  })

  it("a recusa do serviço aparece no diálogo, que fica aberto", async () => {
    const acoes = acoesFalsas()
    acoes.incluirSala = vi.fn(async () => ({ ok: false as const, motivo: "Já existe a sala BXYZ-T-01." }))
    desenhar([sala("BXYZ-1-01")], acoes)
    fireEvent.click(screen.getByRole("button", { name: /Nova sala/ }))
    fireEvent.change(screen.getByLabelText("Número"), { target: { value: "01" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar sala" }))
    expect(await screen.findByText("Já existe a sala BXYZ-T-01.")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Cadastrar sala" })).toBeTruthy()
  })

  it("RF005: Desativar chama desativarSala com o id e mostra a recusa com os usos que impedem", async () => {
    const acoes = acoesFalsas()
    const motivo =
      "A BXYZ-1-01 tem 2 usos daqui para a frente: destinação a Letras (noite, 2026.1); reserva de Coordenação de Turismo em 20/05/2026. Mova ou retire esses usos antes de desativar."
    acoes.desativarSala = vi.fn(async () => ({ ok: false as const, regra: "RN11", motivo }))
    desenhar([sala("BXYZ-1-01", { id: 11 })], acoes)
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    fireEvent.click(screen.getByRole("button", { name: "Desativar" }))
    expect(await screen.findByText(motivo)).toBeTruthy()
    expect(acoes.desativarSala).toHaveBeenCalledWith(11)
  })

  it("Desativar que não responde mostra a falha e libera o botão", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const acoes = acoesFalsas()
    acoes.desativarSala = vi.fn(async () => Promise.reject(new Error("servidor fora")))
    desenhar([sala("BXYZ-1-01", { id: 11 })], acoes)
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    fireEvent.click(screen.getByRole("button", { name: "Desativar" }))
    expect(await screen.findByText("Falha ao gravar no banco.")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Desativar" }).hasAttribute("disabled")).toBe(false)
  })

  it("o detalhe mostra os defeitos da vistoria que a lista já traz", () => {
    desenhar([sala("BXYZ-1-01", { id: 11, defeitos: ["Projetor"], ultimaVistoria: "2026-03-10" })])
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    expect(screen.getByText("Projetor (com defeito)")).toBeTruthy()
  })

  it("sem os itens carregados, não diz que a sala não tem nenhum", () => {
    desenhar([sala("BXYZ-1-01", { id: 11, ultimaVistoria: "2026-03-10" })])
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    expect(screen.getByText("a lista completa fica na vistoria")).toBeTruthy()
  })

  it("a ficha lista as vistorias por semestre que o serviço devolve", async () => {
    const acoes = acoesFalsas()
    acoes.vistoriasDaSala = vi.fn(async () => ({
      ok: true as const,
      dados: {
        total: 2,
        pagina: 1,
        porPagina: 100,
        itens: [
          { id: 2, semestre: "2026.1", data: "2026-03-10", cadeirasEmCondicoes: 28, itensComProblema: 2 },
          { id: 1, semestre: "2025.2", data: null, cadeirasEmCondicoes: null, itensComProblema: 0 },
        ],
      },
    }))
    desenhar([sala("BXYZ-1-01", { id: 11 })], acoes)
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    const tabela = await screen.findByRole("table", { name: "Vistorias por semestre" })
    expect(acoes.vistoriasDaSala).toHaveBeenCalledWith(11)
    const linhas = within(tabela).getAllByRole("row").slice(1).map((l) => l.textContent)
    expect(linhas).toEqual(["2026.110/03/2026282 itens", "2025.2—?nenhum"])
  })

  it("sem vistoria concluída, a ficha diz que não há", async () => {
    desenhar([sala("BXYZ-1-01", { id: 11 })])
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    expect(await screen.findByText("Nenhuma vistoria concluída.")).toBeTruthy()
  })

  it("a falha ao ler as vistorias aparece na ficha", async () => {
    const acoes = acoesFalsas()
    acoes.vistoriasDaSala = vi.fn(async () => ({ ok: false as const, motivo: "Sem permissão para consultar a vistoria." }))
    desenhar([sala("BXYZ-1-01", { id: 11 })], acoes)
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    expect(await screen.findByText("Sem permissão para consultar a vistoria.")).toBeTruthy()
  })

  it("a ficha mostra o histórico da sala que o banco registrou", async () => {
    const acoes = acoesFalsas()
    acoes.historicoDaSala = vi.fn(async () => ({
      ok: true as const,
      dados: {
        total: 1,
        pagina: 1,
        porPagina: 20,
        itens: [
          {
            id: 1,
            em: "2026-03-10T17:05:00.000Z",
            usuario: { id: 4, nome: "Bia Souza" },
            acao: "alteracao" as const,
            entidade: "sala",
            rotulo: "Sala",
            registroId: "11",
            identificacao: "BXYZ-1-01",
            campos: [{ campo: "tipo", antes: "convencional", depois: "laboratorio", rotulo: "Tipo", antesTexto: "sala convencional", depoisTexto: "laboratório" }],
            detalhe: null,
          },
        ],
      },
    }))
    desenhar([sala("BXYZ-1-01", { id: 11 })], acoes)
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    expect(await screen.findByText("Histórico (1)")).toBeTruthy()
    expect(acoes.historicoDaSala).toHaveBeenCalledWith(11)
    expect(screen.getByText(/Tipo: sala convencional → laboratório/)).toBeTruthy()
    expect(screen.getByText(/Bia Souza · 10\/03\/2026/)).toBeTruthy()
  })

  it("Reativar chama reativarSala com o id", async () => {
    const acoes = desenhar([sala("BXYZ-1-01", { id: 11, situacao: "desativada" })])
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    fireEvent.click(screen.getByRole("button", { name: "Reativar" }))
    await waitFor(() => expect(acoes.reativarSala).toHaveBeenCalledWith(11))
  })

  it("sem salas no banco, o estado vazio aponta o cadastro e pnpm db:semente:salas", () => {
    desenhar([])
    expect(document.body.textContent).toContain("Nenhuma sala cadastrada")
    expect(document.body.textContent).toContain("pnpm db:semente:salas")
  })

  it("Registrar indisponibilidade chama marcarIndisponibilidade e a recusa fica visível", async () => {
    const acoes = acoesFalsas()
    acoes.marcarIndisponibilidade = vi.fn(async () => ({ ok: false as const, motivo: "Já há indisponibilidade nesse período." }))
    desenhar([sala("BXYZ-1-01", { id: 11 })], acoes)
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    fireEvent.click(screen.getByRole("button", { name: "Registrar indisponibilidade" }))
    fireEvent.change(screen.getByLabelText("De"), { target: { value: "2026-05-04" } })
    fireEvent.change(screen.getByLabelText("Até"), { target: { value: "2026-05-15" } })
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Troca do piso" } })
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }))
    expect(await screen.findByText("Já há indisponibilidade nesse período.")).toBeTruthy()
    expect(acoes.marcarIndisponibilidade).toHaveBeenCalledWith({ salaId: 11, de: "2026-05-04", ate: "2026-05-15", motivo: "Troca do piso" })
  })

  it("Encerrar indisponibilidade chama encerrarIndisponibilidade com o id da indisponibilidade", async () => {
    const acoes = desenhar([
      sala("BXYZ-1-01", { id: 11, indisponibilidade: { id: 99, de: "2026-05-04", ate: "2026-05-15", motivo: "Obra" } }),
    ])
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    fireEvent.click(screen.getByRole("button", { name: "Encerrar indisponibilidade" }))
    await waitFor(() => expect(acoes.encerrarIndisponibilidade).toHaveBeenCalledWith(99))
  })

  it("os usos atingidos vêm de previaDaIndisponibilidade", async () => {
    const acoes = acoesFalsas()
    acoes.previaDaIndisponibilidade = vi.fn(async () => ({
      ok: true as const,
      dados: { itens: [{ tipo: "aula" as const, referenciaId: 1, rotulo: "TADS-01 · Banco de Dados", faixas: 3 }] },
    }))
    desenhar([sala("BXYZ-1-01", { id: 11 })], acoes)
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    fireEvent.click(screen.getByRole("button", { name: "Registrar indisponibilidade" }))
    expect(await screen.findByText("TADS-01 · Banco de Dados")).toBeTruthy()
    expect(acoes.previaDaIndisponibilidade).toHaveBeenCalledWith({ salaId: 11, de: "2026-05-04", ate: "2026-05-04" })
  })

  it("a janela começa hoje e fica presa ao semestre de trabalho do banco", () => {
    desenhar([sala("BXYZ-1-01", { id: 11 })], acoesFalsas(), { inicio: "2026-08-03", fim: "2026-12-18", hoje: "2026-11-24" })
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    fireEvent.click(screen.getByRole("button", { name: "Registrar indisponibilidade" }))
    const de = screen.getByLabelText("De") as HTMLInputElement
    expect(de.value).toBe("2026-11-24")
    expect([de.min, de.max]).toEqual(["2026-08-03", "2026-12-18"])
    expect((screen.getByLabelText("Até") as HTMLInputElement).value).toBe("2026-11-24")
  })

  it("antes do semestre começar, a janela começa no primeiro dia dele", () => {
    desenhar([sala("BXYZ-1-01", { id: 11 })], acoesFalsas(), { inicio: "2027-02-08", fim: "2027-07-09", hoje: "2026-11-24" })
    fireEvent.click(screen.getByRole("row", { name: /BXYZ-1-01/ }))
    fireEvent.click(screen.getByRole("button", { name: "Registrar indisponibilidade" }))
    expect((screen.getByLabelText("De") as HTMLInputElement).value).toBe("2027-02-08")
  })
})
