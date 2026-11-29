import type { historico } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const replace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/administracao/usuarios",
}))

import { HistoryTab } from "./history-tab"

afterEach(() => {
  cleanup()
  replace.mockClear()
})

const entrada = (extra: Partial<historico.EntradaDoHistorico> = {}): historico.EntradaDoHistorico => ({
  id: 1,
  em: "2026-03-10T17:05:00.000Z",
  usuario: { id: 4, nome: "Bia Souza" },
  acao: "alteracao",
  entidade: "sala",
  rotulo: "Sala",
  registroId: "12",
  identificacao: "BPRI-1-12",
  campos: [{ campo: "capacidade", antes: 30, depois: 28, rotulo: "Capacidade", antesTexto: "30", depoisTexto: "28" }],
  detalhe: null,
  ...extra,
})

const lista = (itens: historico.EntradaDoHistorico[], total = itens.length, pagina = 1) => ({ itens, total, pagina, porPagina: 25 })
const usuarios = [{ id: 4, nome: "Bia Souza" }, { id: 5, nome: "Caio Lima" }]

function desenhar(props: Partial<React.ComponentProps<typeof HistoryTab>> = {}) {
  render(<HistoryTab filtros={{ pagina: 1 }} lista={lista([entrada()])} usuarios={usuarios} {...props} />)
}

describe("HistoryTab", () => {
  it("mostra quando, quem, o que mudou e em qual registro, na hora do campus", () => {
    desenhar()
    const linha = screen.getAllByRole("row")[1]
    expect(within(linha).getByText("10/03/2026, 14:05")).toBeTruthy()
    expect(within(linha).getByText("Bia Souza")).toBeTruthy()
    expect(within(linha).getByText("Alteração")).toBeTruthy()
    expect(within(linha).getByText("Capacidade: 30 → 28")).toBeTruthy()
    // O registro pelo código, como a tela o conhece, e não pelo id do banco.
    expect(within(linha).getByText(/Sala BPRI-1-12/)).toBeTruthy()
    // A chave que a busca por registro aceita continua na linha.
    expect(within(linha).getByText("chave 12")).toBeTruthy()
    expect(screen.getByText("1 alteração")).toBeTruthy()
  })

  it("a inclusão mostra o detalhe, e o valor vazio aparece como vazio", () => {
    desenhar({
      lista: lista([entrada({ acao: "inclusao", detalhe: "Importada do PDF", campos: [{ campo: "motivo", antes: null, depois: "Visita", rotulo: "Motivo", antesTexto: "vazio", depoisTexto: "Visita" }] })]),
    })
    expect(screen.getByText("Importada do PDF")).toBeTruthy()
    expect(screen.getByText("Motivo: vazio → Visita")).toBeTruthy()
  })

  it("filtrar por usuário volta à primeira página e põe o filtro na URL", () => {
    desenhar({ filtros: { pagina: 3 } })
    fireEvent.change(screen.getByLabelText("Usuário"), { target: { value: "5" } })
    expect(replace).toHaveBeenCalledWith("/administracao/usuarios?aba=historico&usuario=5", { scroll: false })
  })

  it("filtra por tipo de registro, ação e período", () => {
    desenhar()
    fireEvent.change(screen.getByLabelText("Tipo de registro"), { target: { value: "reserva" } })
    expect(replace).toHaveBeenLastCalledWith("/administracao/usuarios?aba=historico&tipo=reserva", { scroll: false })
    fireEvent.change(screen.getByLabelText("Ação"), { target: { value: "exclusao" } })
    expect(replace).toHaveBeenLastCalledWith("/administracao/usuarios?aba=historico&acao=exclusao", { scroll: false })
    fireEvent.change(screen.getByLabelText("De"), { target: { value: "2026-03-01" } })
    expect(replace).toHaveBeenLastCalledWith("/administracao/usuarios?aba=historico&de=2026-03-01", { scroll: false })
  })

  it("busca um registro pela chave", () => {
    desenhar()
    fireEvent.change(screen.getByLabelText("Registro"), { target: { value: "BPRI-1-01" } })
    fireEvent.submit(screen.getByRole("search"))
    expect(replace).toHaveBeenCalledWith("/administracao/usuarios?aba=historico&registro=BPRI-1-01", { scroll: false })
  })

  it("pagina pelo total do serviço", () => {
    desenhar({ filtros: { pagina: 2, entidade: "sala" }, lista: lista([entrada()], 60, 2) })
    expect(screen.getByText("Página 2 de 3")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" }))
    expect(replace).toHaveBeenCalledWith("/administracao/usuarios?aba=historico&tipo=sala&pagina=3", { scroll: false })
    fireEvent.click(screen.getByRole("button", { name: "Página anterior" }))
    expect(replace).toHaveBeenLastCalledWith("/administracao/usuarios?aba=historico&tipo=sala", { scroll: false })
  })

  it("sem alteração, diz que não achou e sugere mudar os filtros", () => {
    desenhar({ lista: lista([]) })
    expect(screen.getByText("Nenhuma alteração encontrada")).toBeTruthy()
  })

  it("a recusa da leitura aparece no lugar da tabela", () => {
    desenhar({ lista: null, erro: "Sem permissão para consultar a administração." })
    expect(screen.getByText("Sem permissão para consultar a administração.")).toBeTruthy()
    expect(screen.queryByRole("table")).toBeNull()
  })
})
