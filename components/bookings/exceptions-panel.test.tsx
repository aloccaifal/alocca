import type { disponibilidade } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const replace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/salas/reservas/excecoes",
}))

import { ExceptionsPanel } from "./exceptions-panel"

afterEach(() => {
  cleanup()
  replace.mockClear()
})

const faixa = (id: number, ordem: number, inicio: string, fim: string) => ({ id, ordem, turnoId: 1, turno: "Manhã", inicio, fim })

const ev = (extra: Partial<disponibilidade.EventualidadeDaLista> = {}): disponibilidade.EventualidadeDaLista => ({
  id: 7,
  tipo: "turma_fora",
  situacao: "ativa",
  motivo: "Visita técnica",
  data: "2026-04-15",
  turma: { id: 3, nome: "931C" },
  turno: { id: 1, nome: "Manhã" },
  disciplina: null,
  faixas: [],
  salaLiberada: { id: 11, codigo: "BPRI-1-03" },
  salaDestino: null,
  dataDestino: null,
  faixasDestino: [],
  semOcorrencia: false,
  registrada: { em: "2026-04-01T12:00:00.000Z", por: "Marina Costa" },
  desfeita: null,
  podeDesfazer: true,
  ...extra,
})

const acoesFalsas = () => ({
  registrar: vi.fn(async () => ({ ok: true as const, dados: ev() })),
  previaDoDesfazer: vi.fn(async () => ({ ok: true as const, dados: { eventualidade: ev(), voltam: [], conflitos: [], precisaConfirmar: false, aviso: null } })),
  desfazer: vi.fn(async () => ({ ok: true as const, dados: ev({ situacao: "desfeita" }) })),
  salasLivres: vi.fn(),
  alterarMotivo: vi.fn(async () => ({ ok: true as const, dados: ev({ motivo: "Visita à usina" }) })),
})

const dados = (excecoes: disponibilidade.EventualidadeDaLista[], contagem = { ativas: excecoes.length, desfeitas: 0, todas: excecoes.length }) => ({
  semestre: { codigo: "2026.1", inicio: "2026-02-09", fim: "2026-07-10" },
  excecoes,
  contagem,
})

function desenhar(props: Partial<React.ComponentProps<typeof ExceptionsPanel>> = {}) {
  const acoes = acoesFalsas()
  render(
    <ExceptionsPanel
      filtros={{ situacao: "ativas" }}
      dados={dados([ev(), ev({ id: 8, tipo: "aula_nao_ocorre", disciplina: "Física", faixas: [faixa(11, 1, "07:00", "07:50"), faixa(12, 2, "07:50", "08:40")], motivo: "Capacitação" })])}
      turmas={[{ id: 3, nome: "931C" }, { id: 4, nome: "932C" }]}
      hoje="2026-04-10"
      acoes={acoes}
      {...props}
    />,
  )
  return acoes
}

const linhaDe = (texto: string) => screen.getAllByRole("row").find((r) => r.textContent?.includes(texto)) as HTMLElement

describe("ExceptionsPanel", () => {
  it("lista cada exceção com a data, a turma, o tipo, as faixas e o motivo", () => {
    desenhar()
    const fora = linhaDe("Visita técnica")
    expect(within(fora).getByText("15/04/2026")).toBeTruthy()
    expect(within(fora).getByText("931C")).toBeTruthy()
    expect(within(fora).getByText("Turma fora numa data")).toBeTruthy()
    expect(within(fora).getByText("Turno da manhã inteiro")).toBeTruthy()
    const aula = linhaDe("Capacitação")
    expect(within(aula).getByText("Aula que não vai ocorrer")).toBeTruthy()
    expect(within(aula).getByText("Física · 1ª e 2ª aulas da manhã (07:00 às 08:40)")).toBeTruthy()
    expect(screen.getByText("2 exceções")).toBeTruthy()
  })

  it("as situações têm a contagem do serviço, e escolher uma vai para a URL", () => {
    desenhar({ dados: dados([ev()], { ativas: 1, desfeitas: 4, todas: 5 }) })
    fireEvent.click(screen.getByRole("button", { name: "Desfeitas 4" }))
    expect(replace).toHaveBeenCalledWith("/salas/reservas/excecoes?situacao=desfeitas", { scroll: false })
  })

  it("filtra pela busca, pelo tipo e pelo período", () => {
    desenhar()
    fireEvent.change(screen.getByLabelText("Buscar turma ou motivo"), { target: { value: "931C" } })
    fireEvent.submit(screen.getByRole("search"))
    expect(replace).toHaveBeenLastCalledWith("/salas/reservas/excecoes?q=931C", { scroll: false })
    fireEvent.change(screen.getByLabelText("Tipo"), { target: { value: "aula_nao_ocorre" } })
    expect(replace).toHaveBeenLastCalledWith("/salas/reservas/excecoes?tipo=aula_nao_ocorre", { scroll: false })
    fireEvent.change(screen.getByLabelText("De"), { target: { value: "2026-04-01" } })
    expect(replace).toHaveBeenLastCalledWith("/salas/reservas/excecoes?de=2026-04-01", { scroll: false })
  })

  it("Alterar motivo grava só o motivo, e a recusa fica no diálogo", async () => {
    const acoes = desenhar()
    acoes.alterarMotivo.mockResolvedValueOnce({ ok: false as const, motivo: "A eventualidade já foi desfeita." } as never)
    fireEvent.click(within(linhaDe("Visita técnica")).getByRole("button", { name: "Alterar motivo" }))
    const campo = screen.getByLabelText("Motivo")
    expect((campo as HTMLInputElement).value).toBe("Visita técnica")
    fireEvent.change(campo, { target: { value: "Visita à usina" } })
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }))
    expect(await screen.findByText("A eventualidade já foi desfeita.")).toBeTruthy()
    expect(acoes.alterarMotivo).toHaveBeenCalledWith({ id: 7, motivo: "Visita à usina" })
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("motivo vazio não grava", () => {
    const acoes = desenhar()
    fireEvent.click(within(linhaDe("Visita técnica")).getByRole("button", { name: "Alterar motivo" }))
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "  " } })
    expect((screen.getByRole("button", { name: "Salvar" }) as HTMLButtonElement).disabled).toBe(true)
    expect(acoes.alterarMotivo).not.toHaveBeenCalled()
  })

  it("Desfazer abre a prévia do serviço para aquela exceção", async () => {
    const acoes = desenhar()
    fireEvent.click(within(linhaDe("Visita técnica")).getByRole("button", { name: "Desfazer" }))
    await waitFor(() => expect(acoes.previaDoDesfazer).toHaveBeenCalledWith(7))
  })

  it("a desfeita e a que já passou não têm ações; a desfeita diz quem desfez", () => {
    desenhar({
      filtros: { situacao: "todas" },
      dados: dados([
        ev({ situacao: "desfeita", podeDesfazer: false, desfeita: { em: "2026-04-02T12:00:00.000Z", por: "Joana Prado" } }),
        ev({ id: 9, data: "2026-03-02", motivo: "Passada", podeDesfazer: false }),
      ]),
    })
    const desfeita = linhaDe("Visita técnica")
    expect(within(desfeita).getByText("Desfeita por Joana Prado em 02/04/2026")).toBeTruthy()
    expect(within(desfeita).queryByRole("button")).toBeNull()
    expect(within(linhaDe("Passada")).queryByRole("button")).toBeNull()
  })

  it("Nova exceção registra a turma fora numa data, com o motivo", async () => {
    const acoes = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Nova exceção" }))
    fireEvent.change(screen.getByLabelText("Turma"), { target: { value: "4" } })
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-04-20" } })
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Jogos escolares" } })
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(acoes.registrar).toHaveBeenCalledWith({ tipo: "turma_fora", turmaId: 4, data: "2026-04-20", motivo: "Jogos escolares" })
  })

  it("sem exceção, diz o que tentar; com a leitura recusada, mostra o motivo", () => {
    desenhar({ dados: dados([]) })
    expect(screen.getByText("Nenhuma exceção")).toBeTruthy()
    cleanup()
    desenhar({ dados: null, erro: "Sem permissão para consultar reservas." })
    expect(screen.getByText("Sem permissão para consultar reservas.")).toBeTruthy()
    expect(screen.queryByRole("table")).toBeNull()
  })
})
