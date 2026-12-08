import type { disponibilidade } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

const replace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/salas/reservas",
}))

import type { AcoesDeReservas } from "./acoes"
import type { FiltrosDeReservas } from "./booking-filters"
import { BookingsPanel } from "./bookings-panel"

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  cleanup()
  replace.mockClear()
})

const faixa = (ordem: number, inicio: string, fim: string) => ({ id: ordem, ordem, turnoId: 1, turno: "Manhã", inicio, fim })
const turnos = [{ id: 1, nome: "Manhã", faixas: [{ id: 1, ordem: 1, inicio: "07:00", fim: "07:50" }, { id: 2, ordem: 2, inicio: "07:50", fim: "08:40" }] }]
const salas = [{ id: 1, codigo: "BPRI-1-01", capacidade: 40 }, { id: 2, codigo: "BPRI-1-02", capacidade: 20 }]

const reserva = (id: number, extra: Partial<disponibilidade.ReservaDaLista> = {}): disponibilidade.ReservaDaLista => ({
  id,
  data: "2026-04-15",
  sala: { id: 1, codigo: "BPRI-1-01" },
  faixas: [faixa(1, "07:00", "07:50"), faixa(2, "07:50", "08:40")],
  responsavel: { nome: "Ana Souza", vinculo: "Docente", contato: null },
  finalidade: "evento",
  participantesPrevistos: 30,
  acimaDaCapacidadeConfirmada: false,
  situacao: "ativa",
  cancelamento: null,
  serie: null,
  autorizacaoAnexada: false,
  podeMudar: true,
  ...extra,
})

const lista = (itens: disponibilidade.ReservaDaLista[], extra: Partial<disponibilidade.ListaDeReservas> = {}): disponibilidade.ListaDeReservas => ({
  itens,
  total: itens.length,
  pagina: 1,
  porPagina: 10,
  porSituacao: { ativa: itens.length, cancelada: 2 },
  ...extra,
})

const filtros: FiltrosDeReservas = { situacao: "ativa", pagina: 1, porPagina: 10 }

function acoes(): AcoesDeReservas {
  return {
    previa: vi.fn(),
    previaDaAlteracao: vi.fn(),
    registrar: vi.fn(),
    alterar: vi.fn(),
    cancelar: vi.fn(async () => ({ ok: true as const, dados: reserva(1) })),
    cancelarSerie: vi.fn(async () => ({ ok: true as const, dados: { itens: [] } })),
  }
}

function desenhar({ l = lista([reserva(1), reserva(2, { sala: { id: 2, codigo: "BPRI-1-02" } })]) as disponibilidade.ListaDeReservas | null, f = filtros, erro = undefined as string | undefined, a = acoes() } = {}) {
  render(<BookingsPanel lista={l} erro={erro} filtros={f} turnos={turnos} salas={salas} hoje="2026-04-10" acoes={a} />)
  return a
}

describe("BookingsPanel: lista", () => {
  it("mostra as reservas como o serviço as devolveu", () => {
    desenhar()
    const linha = screen.getByText("BPRI-1-01").closest("tr") as HTMLElement
    expect(within(linha).getByText("15/04/2026")).toBeTruthy()
    expect(within(linha).getByText("1ª e 2ª aulas da manhã (07:00 às 08:40)")).toBeTruthy()
    expect(within(linha).getByText("Ana Souza")).toBeTruthy()
    expect(within(linha).getByText("Evento")).toBeTruthy()
    expect(within(linha).getByText("30")).toBeTruthy()
  })

  it("a série aparece sob a data, e a cancelada traz o motivo sem ações", () => {
    desenhar({
      l: lista([
        reserva(1, { serie: { id: 9, tipo: "toda_semana", rotulo: "Toda quarta de 15/04 a 13/05" } }),
        reserva(2, { situacao: "cancelada", cancelamento: { motivo: "Sala em obra", em: "2026-04-01T10:00:00Z", por: "Maria" }, podeMudar: false }),
      ]),
    })
    expect(screen.getByText("Toda quarta de 15/04 a 13/05")).toBeTruthy()
    const cancelada = screen.getByText("Sala em obra").closest("tr") as HTMLElement
    expect(within(cancelada).queryByRole("button", { name: "Alterar" })).toBeNull()
  })

  it("reserva que já passou não oferece alterar nem cancelar", () => {
    desenhar({ l: lista([reserva(1, { podeMudar: false })]) })
    expect(screen.queryByRole("button", { name: "Alterar" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Cancelar reserva" })).toBeNull()
  })

  it("os contadores por situação vêm do serviço", () => {
    desenhar()
    expect(screen.getByRole("button", { name: /Ativas/ }).textContent).toContain("2")
    expect(screen.getByRole("button", { name: /Canceladas/ }).textContent).toContain("2")
    expect(screen.getByRole("button", { name: /Todas/ }).textContent).toContain("4")
  })

  it("sem reservas, diz que não há nada com esses filtros", () => {
    desenhar({ l: lista([]) })
    expect(screen.getByText("Nenhuma reserva")).toBeTruthy()
  })

  it("a recusa de ler a lista aparece", () => {
    desenhar({ l: null, erro: "Sem permissão." })
    expect(screen.getByText("Sem permissão.")).toBeTruthy()
  })
})

describe("BookingsPanel: filtros na URL", () => {
  it("trocar a situação reescreve a URL e volta à primeira página", () => {
    desenhar({ f: { ...filtros, pagina: 3 } })
    fireEvent.click(screen.getByRole("button", { name: /Canceladas/ }))
    expect(replace).toHaveBeenCalledWith("/salas/reservas?situacao=cancelada", { scroll: false })
  })

  it("a busca vai à URL ao teclar Enter", () => {
    desenhar()
    const campo = screen.getByRole("searchbox", { name: "Buscar sala ou responsável" })
    fireEvent.change(campo, { target: { value: "Ana" } })
    fireEvent.submit(campo.closest("form") as HTMLFormElement)
    expect(replace).toHaveBeenCalledWith("/salas/reservas?busca=Ana", { scroll: false })
  })

  it("quando a busca da URL muda (voltar, avançar), o campo mostra a nova busca", () => {
    const l = lista([reserva(1)])
    const { rerender } = render(<BookingsPanel lista={l} filtros={{ ...filtros, busca: "Ana" }} turnos={turnos} salas={salas} hoje="2026-04-10" acoes={acoes()} />)
    const campo = () => screen.getByRole("searchbox", { name: "Buscar sala ou responsável" }) as HTMLInputElement
    expect(campo().value).toBe("Ana")
    rerender(<BookingsPanel lista={l} filtros={{ ...filtros, busca: "Maria" }} turnos={turnos} salas={salas} hoje="2026-04-10" acoes={acoes()} />)
    expect(campo().value).toBe("Maria")
    rerender(<BookingsPanel lista={l} filtros={filtros} turnos={turnos} salas={salas} hoje="2026-04-10" acoes={acoes()} />)
    expect(campo().value).toBe("")
  })

  it("o intervalo de datas e o turno vão à URL; Limpar filtros volta ao padrão", () => {
    desenhar({ f: { ...filtros, de: "2026-04-01", turnoId: 1 } })
    fireEvent.change(screen.getByLabelText("Até o dia"), { target: { value: "2026-05-01" } })
    expect(replace).toHaveBeenLastCalledWith("/salas/reservas?de=2026-04-01&ate=2026-05-01&turno=1", { scroll: false })
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }))
    expect(replace).toHaveBeenLastCalledWith("/salas/reservas", { scroll: false })
  })

  it("a paginação é do servidor: o total vem dele e a página nova vai à URL", () => {
    desenhar({ l: lista([reserva(1)], { total: 35 }), f: filtros })
    expect(screen.getByText("1–1 de 35")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /próxima/i }))
    expect(replace).toHaveBeenCalledWith("/salas/reservas?pagina=2", { scroll: false })
  })
})

describe("BookingsPanel: cancelar", () => {
  it("pede o motivo e cancela a reserva", async () => {
    const a = desenhar()
    fireEvent.click(within(screen.getByText("BPRI-1-01").closest("tr") as HTMLElement).getByRole("button", { name: "Cancelar reserva" }))
    const botao = screen.getAllByRole("button", { name: "Cancelar reserva" }).at(-1) as HTMLButtonElement
    expect(botao.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Sem aula" } })
    fireEvent.click(botao)
    await waitFor(() => expect(a.cancelar).toHaveBeenCalledWith({ id: 1, motivo: "Sem aula" }))
    await waitFor(() => expect(screen.queryByLabelText("Motivo")).toBeNull())
  })

  it("na série, deixa cancelar só esta data ou a série de hoje em diante", async () => {
    const a = desenhar({ l: lista([reserva(1, { serie: { id: 9, tipo: "toda_semana", rotulo: "Toda quarta" } })]) })
    fireEvent.click(screen.getByRole("button", { name: "Cancelar reserva" }))
    fireEvent.click(screen.getByRole("radio", { name: /A série, de hoje em diante/ }))
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Fim do evento" } })
    fireEvent.click(screen.getAllByRole("button", { name: "Cancelar reserva" }).at(-1) as HTMLButtonElement)
    await waitFor(() => expect(a.cancelarSerie).toHaveBeenCalledWith({ serieId: 9, motivo: "Fim do evento" }))
    expect(a.cancelar).not.toHaveBeenCalled()
  })

  it("a recusa do serviço fica no diálogo", async () => {
    const a = acoes()
    a.cancelar = vi.fn(async () => ({ ok: false as const, motivo: "A reserva já passou." }))
    desenhar({ a })
    fireEvent.click(within(screen.getByText("BPRI-1-01").closest("tr") as HTMLElement).getByRole("button", { name: "Cancelar reserva" }))
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "x" } })
    fireEvent.click(screen.getAllByRole("button", { name: "Cancelar reserva" }).at(-1) as HTMLButtonElement)
    expect(await screen.findByText("A reserva já passou.")).toBeTruthy()
    expect(screen.getByLabelText("Motivo")).toBeTruthy()
  })
})

describe("BookingsPanel: importar reservas recorrentes (RF088, RF095)", () => {
  const previaDaPlanilha = {
    cadastro: "reservas-recorrentes" as const,
    titulo: "Reservas recorrentes",
    assinatura: "c".repeat(64),
    colunas: [
      { chave: "sala", titulo: "Sala" },
      { chave: "dia", titulo: "Dia da semana" },
    ],
    linhas: [
      {
        linha: 2,
        valores: { sala: "BPRI-1-11", dia: "Quarta" },
        acao: "inclui" as const,
        nota: "Toda quarta de 25/11 a 16/12: 3 datas; 1 data com uso fica de fora: 02/12 (Reserva: Outra (Grêmio estudantil))",
        problema: null,
      },
      { linha: 3, valores: { sala: "BXXX-1-01", dia: "Quarta" }, acao: null, nota: null, problema: "Sala BXXX-1-01 não cadastrada" },
    ],
    totais: { inclui: 1, atualiza: 0, sem_mudanca: 0, com_problema: 1 },
  }

  function comImportacao() {
    const importacao = {
      previa: vi.fn<(dados: FormData) => Promise<unknown>>(async () => ({ ok: true as const, dados: previaDaPlanilha })),
      importar: vi.fn<(dados: FormData) => Promise<unknown>>(async () => ({
        ok: true as const,
        dados: { totais: { inclui: 1, atualiza: 0, sem_mudanca: 0 }, recusadas: [], senhas: [] },
      })),
    }
    render(
      <BookingsPanel
        lista={lista([reserva(1)])}
        filtros={filtros}
        turnos={turnos}
        salas={salas}
        hoje="2026-04-10"
        acoes={acoes()}
        importacao={{ semestreId: 1, acoes: importacao as never }}
      />,
    )
    return importacao
  }

  it("o botão abre a importação com a planilha modelo das reservas recorrentes do semestre da tela (RF088)", () => {
    comImportacao()
    fireEvent.click(screen.getByRole("button", { name: "Importar reservas recorrentes" }))
    const dialogo = screen.getByRole("dialog")
    expect(within(dialogo).getByRole("heading", { name: "Importar reservas recorrentes" })).toBeTruthy()
    expect(within(dialogo).getByRole("link", { name: "Baixar planilha modelo" }).getAttribute("href")).toBe(
      "/api/planilhas-modelo/reservas-recorrentes?semestre=1",
    )
  })

  it("mostra as datas com uso que ficam de fora e grava só as linhas confirmadas (RF095, RN43)", async () => {
    const importacao = comImportacao()
    fireEvent.click(screen.getByRole("button", { name: "Importar reservas recorrentes" }))
    fireEvent.change(screen.getByLabelText("Planilha"), { target: { files: [new File(["x"], "reservas.xlsx")] } })
    fireEvent.click(screen.getByRole("button", { name: "Validar planilha" }))
    expect(
      await screen.findByText("Toda quarta de 25/11 a 16/12: 3 datas; 1 data com uso fica de fora: 02/12 (Reserva: Outra (Grêmio estudantil))"),
    ).toBeTruthy()
    expect(screen.getByText("Sala BXXX-1-01 não cadastrada")).toBeTruthy()
    expect(importacao.previa.mock.calls[0][0].get("cadastro")).toBe("reservas-recorrentes")
    expect(importacao.importar).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Gravar 1 linha" }))
    await screen.findByText("1 incluída · 0 atualizadas.")
    const dados = importacao.importar.mock.calls[0][0]
    expect(dados.get("semestreId")).toBe("1")
    expect(dados.getAll("linha")).toEqual(["2"])
  })

  it("quem só consulta as reservas não vê o botão de importar", () => {
    desenhar()
    expect(screen.queryByRole("button", { name: "Importar reservas recorrentes" })).toBeNull()
  })
})
