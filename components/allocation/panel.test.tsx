import type { alocacao } from "@aloca/contracts"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { Resultado } from "@/lib/server/resultado"

import type { AcoesDaAlocacao } from "./acoes"
import type { Filtros } from "./filtros"
import { AllocationPanel } from "./panel"

const push = vi.fn()
const replace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace, prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/alocacao/turmas/12-911c-manha/alocar",
}))

afterEach(() => {
  cleanup()
  push.mockClear()
  replace.mockClear()
})

const sala = (id: number, codigo: string, capacidade: number | null) => ({ id, codigo, capacidade })

const turma = (salaReferencia: alocacao.SalaResumida | null = null) =>
  ({
    id: 12,
    nome: "911C Manhã",
    curso: { id: 1, sigla: "DS", nome: "Desenvolvimento de Sistemas" },
    turno: { id: 1, nome: "Manhã" },
    quantidadeConsiderada: 35,
    estimativaAlunos: 35,
    salaReferencia,
    disciplinas: [],
  }) as unknown as alocacao.TurmaDetalhada

const candidata = (id: number, codigo: string, extra: Partial<alocacao.SalaCandidata> = {}): alocacao.SalaCandidata => ({
  sala: { id, codigo, bloco: { id: 2, sigla: codigo.split("-")[0] }, tipo: "convencional", capacidade: 40 },
  livres: 19,
  total: 19,
  doBloco: true,
  cabe: true,
  sobra: false,
  destinada: false,
  anterior: false,
  defeitos: [],
  impedimentos: [],
  motivo: ["livre em todas as faixas", "do bloco do curso", "cabe 35 em 40 cadeiras"],
  ...extra,
})

const sugestoes: alocacao.Sugestoes = {
  quantidadeConsiderada: 35,
  picoDefinidoPor: "Física",
  aulasNaSala: 19,
  sugestoes: [
    candidata(7, "BINF-T-02"),
    candidata(4, "BPRI-1-04", {
      livres: 15,
      doBloco: false,
      motivo: ["livre em 15 de 19 aulas", "fora do bloco do curso", "cabe 35 em 40 cadeiras"],
    }),
  ],
  foraDasSugestoes: [
    candidata(21, "BPRI-T-05", { impedimentos: ["uso fixo no turno: Coral"], motivo: ["livre em todas as faixas"] }),
  ],
  avisos: [],
}

const previa = (extra: Partial<alocacao.PreviaDaSala> = {}): alocacao.PreviaDaSala => ({
  sala: sala(7, "BINF-T-02", 40),
  salaAnterior: null,
  desde: "2026-11-24",
  recebem: [{ id: 1, disciplina: "Física", quando: "segunda-feira, 1ª e 2ª aulas da manhã" }],
  semSala: [],
  mantidas: [],
  capacidade: { quantidade: 35, capacidade: 40, situacao: "cabe" },
  precisaConfirmar: false,
  avisos: [],
  tambemEm: null,
  ...extra,
})

const gravada = (): Resultado<alocacao.SalaGravada> => ({
  ok: true,
  dados: { turma: turma(sala(7, "BINF-T-02", 40)), semSala: [], tambemEm: null },
})

function acoesFalsas(p: Resultado<alocacao.PreviaDaSala> = { ok: true, dados: previa() }) {
  return {
    previa: vi.fn(async () => p),
    alocar: vi.fn(async () => gravada()),
    trocar: vi.fn(async () => gravada()),
  } satisfies AcoesDaAlocacao
}

const opcoes = {
  blocos: [
    { id: 1, sigla: "BPRI", nome: "Bloco Principal" },
    { id: 2, sigla: "BINF", nome: "Bloco de Informática" },
  ],
  itens: ["Projetor", "Ar-condicionado"],
}

function renderPainel({
  salaReferencia = null as alocacao.SalaResumida | null,
  acoes = acoesFalsas(),
  filtros = { itens: [] } as Filtros,
  lista = sugestoes,
} = {}) {
  render(
    <AllocationPanel turma={turma(salaReferencia)} sugestoes={lista} filtros={filtros} opcoes={opcoes} acoes={acoes} />,
  )
  return acoes
}

/** O cartão de uma sala é o <li> cujo título é o código dela. */
const cartaoDaSala = (codigo: string) =>
  [...document.querySelectorAll("ul li")].find((li) => li.querySelector("b")?.textContent === codigo) ?? null

/* Radix ativa a aba no mouseDown; um click sozinho não troca. */
const abrirAba = (nome: RegExp) => {
  const aba = screen.getByRole("tab", { name: nome })
  fireEvent.mouseDown(aba, { button: 0 })
  fireEvent.click(aba)
}

async function escolherSala(codigo: string) {
  const cartao = cartaoDaSala(codigo)
  if (!cartao) throw new Error(`${codigo} não está na lista`)
  await act(async () => {
    fireEvent.click(within(cartao as HTMLElement).getByRole("button", { name: "Escolher" }))
  })
  return screen.getByRole("dialog")
}

describe("AllocationPanel", () => {
  it("dá o título pelo que a turma tem e mostra a quantidade e o pico do serviço", () => {
    renderPainel()
    expect(screen.getByRole("heading", { level: 1, name: /Alocação da 911C/ })).toBeTruthy()
    expect(screen.getByText(/Desenvolvimento de Sistemas · Manhã/)).toBeTruthy()
    expect(screen.getByText(/35 alunos considerados \(pico em Física\)/)).toBeTruthy()
    expect(screen.getByText(/19 aulas usam a sala de referência/)).toBeTruthy()
    expect(screen.getByRole("link", { name: "Cancelar" }).getAttribute("href")).toBe("/alocacao/turmas/12-911c-manha")
  })

  it("mostra as sugestões do serviço na ordem e os motivos", () => {
    renderPainel()
    const cartoes = [...document.querySelectorAll("ul li")].map((li) => li.querySelector("b")?.textContent)
    expect(cartoes).toEqual(["BINF-T-02", "BPRI-1-04"])
    const primeira = cartaoDaSala("BINF-T-02") as HTMLElement
    expect(primeira.textContent).toContain("1")
    expect(primeira.textContent).toContain("livre em todas as faixas")
    expect(cartaoDaSala("BPRI-1-04")?.textContent).toContain("livre em 15 de 19 aulas")
    expect(screen.getByRole("tab", { name: /Sugestões 2/ })).toBeTruthy()
    expect(screen.getByRole("tab", { name: /Todas as salas 3/ })).toBeTruthy()
  })

  it("RF007: curso sem bloco de referência, as sugestões vêm com o aviso de bloco não informado", () => {
    const aviso =
      "O curso Desenvolvimento de Sistemas não tem bloco de referência: a ordem das salas não considera o bloco. Informe o bloco de referência em Cadastros, na aba Cursos."
    const semBloco = ["livre em todas as faixas", "bloco de referência do curso não informado", "cabe 35 em 40 cadeiras"]
    renderPainel({
      lista: {
        ...sugestoes,
        sugestoes: [candidata(7, "BINF-T-02", { doBloco: false, motivo: semBloco })],
        avisos: [aviso],
      },
    })
    expect(screen.getByText(aviso)).toBeTruthy()
    expect(cartaoDaSala("BINF-T-02")?.textContent).toContain("bloco de referência do curso não informado")
    expect(cartaoDaSala("BINF-T-02")?.textContent).not.toContain("fora do bloco do curso")
  })

  it("com o bloco do curso informado, não há aviso", () => {
    renderPainel()
    expect(screen.queryByText(/não tem bloco de referência/)).toBeNull()
  })

  it("salas fora das sugestões só aparecem ao pedir todas, com o impedimento", () => {
    renderPainel()
    expect(cartaoDaSala("BPRI-T-05")).toBeNull()
    expect(screen.getByText(/1 sala fica fora das sugestões/)).toBeTruthy()
    abrirAba(/Todas as salas/)
    const fora = cartaoDaSala("BPRI-T-05") as HTMLElement
    expect(fora.textContent).toContain("Fora das sugestões: uso fixo no turno: Coral")
    // Ainda pode ser escolhida.
    expect(within(fora).getByRole("button", { name: "Escolher" })).toBeTruthy()
  })

  it("prévia que falha por conexão mostra a falha, em vez de ficar calculando", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const acoes = acoesFalsas()
    acoes.previa = vi.fn(async () => Promise.reject(new Error("sem rede")))
    renderPainel({ acoes })
    const dialogo = await escolherSala("BINF-T-02")
    expect(await within(dialogo).findByText(/Não deu para calcular o que muda/)).toBeTruthy()
    expect(within(dialogo).queryByText("Calculando o que muda…")).toBeNull()
  })

  it("antes de gravar mostra a prévia: quem recebe, quem fica sem sala, o que se mantém e a turma do outro semestre", async () => {
    const acoes = renderPainel({
      acoes: acoesFalsas({
        ok: true,
        dados: previa({
          semSala: [{ id: 2, disciplina: "Química", quando: "terça-feira, 3ª aula da manhã", conflitos: [{ data: "2026-11-25", tipo: "aula" }] }],
          mantidas: [{ id: 3, disciplina: "Robótica", quando: "quarta-feira, 1ª aula da manhã", sala: "BINF-1-02", origem: "horario_oficial" }],
          avisos: ["A BINF-T-02 está destinada a Informática nesse turno (RN28)."],
          tambemEm: { turmaId: 30, turma: "911C Manhã", semestre: "2027.2" },
        }),
      }),
    })
    const dialogo = await escolherSala("BINF-T-02")
    expect(acoes.previa).toHaveBeenCalledWith({ turmaId: 12, salaId: 7 })
    expect(within(dialogo).getByRole("heading", { name: "Alocar a 911C na BINF-T-02" })).toBeTruthy()
    expect(dialogo.textContent).toContain("segunda-feira, 1ª e 2ª aulas da manhã")
    expect(dialogo.textContent).toContain("terça-feira, 3ª aula da manhã")
    expect(dialogo.textContent).toContain("Robótica")
    expect(dialogo.textContent).toContain("BINF-1-02")
    expect(dialogo.textContent).toContain("35 alunos para 40 cadeiras")
    expect(dialogo.textContent).toContain("destinada a Informática")
    expect(dialogo.textContent).toContain("A 911C Manhã do 2027.2 também recebe a BINF-T-02")
  })

  it("aloca a turma sem sala e volta para a turma", async () => {
    const acoes = renderPainel()
    const dialogo = await escolherSala("BINF-T-02")
    await act(async () => {
      fireEvent.click(within(dialogo).getByRole("button", { name: "Salvar alocação" }))
    })
    expect(acoes.alocar).toHaveBeenCalledWith({ turmaId: 12, salaId: 7, confirmarCapacidade: false })
    expect(acoes.trocar).not.toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith("/alocacao/turmas/12-911c-manha")
  })

  it("acima da capacidade pede confirmação e reenvia com confirmarCapacidade", async () => {
    const acoes = renderPainel({
      acoes: acoesFalsas({
        ok: true,
        dados: previa({ capacidade: { quantidade: 45, capacidade: 40, situacao: "acima" }, precisaConfirmar: true }),
      }),
    })
    const dialogo = await escolherSala("BINF-T-02")
    expect(within(dialogo).getByText("Acima da capacidade")).toBeTruthy()
    expect(within(dialogo).queryByRole("button", { name: "Salvar alocação" })).toBeNull()
    await act(async () => {
      fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar e salvar" }))
    })
    expect(acoes.alocar).toHaveBeenCalledWith(expect.objectContaining({ confirmarCapacidade: true }))
  })

  it("se o serviço recusa pela RN25 ao gravar, pergunta e reenvia confirmando", async () => {
    const acoes = acoesFalsas()
    acoes.alocar.mockResolvedValueOnce({ ok: false, motivo: "São 45 alunos para 40 cadeiras na BINF-T-02.", regra: "RN25" })
    renderPainel({ acoes })
    const dialogo = await escolherSala("BINF-T-02")
    await act(async () => {
      fireEvent.click(within(dialogo).getByRole("button", { name: "Salvar alocação" }))
    })
    expect(dialogo.textContent).toContain("São 45 alunos para 40 cadeiras")
    expect(push).not.toHaveBeenCalled()
    await act(async () => {
      fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar e salvar" }))
    })
    expect(acoes.alocar).toHaveBeenLastCalledWith(expect.objectContaining({ confirmarCapacidade: true }))
    expect(push).toHaveBeenCalled()
  })

  it("turma com sala usa trocar com a data a partir de", async () => {
    const acoes = renderPainel({ salaReferencia: sala(24, "BPRI-1-24", 40) })
    expect(screen.getByRole("heading", { level: 1, name: /Troca de sala da 911C/ })).toBeTruthy()
    const dialogo = await escolherSala("BINF-T-02")
    expect(within(dialogo).getByRole("heading", { name: "Trocar a sala da 911C" })).toBeTruthy()
    const data = within(dialogo).getByLabelText("A partir de") as HTMLInputElement
    // A data começa na primeira em que a troca pode valer, a que a prévia devolve.
    await waitFor(() => expect(data.value).toBe("2026-11-24"))
    await act(async () => {
      fireEvent.change(data, { target: { value: "2026-12-01" } })
    })
    expect(acoes.previa).toHaveBeenLastCalledWith({ turmaId: 12, salaId: 7, aPartirDe: "2026-12-01" })
    expect(dialogo.textContent).toContain("Até a véspera, a turma continua na BPRI-1-24")
    await act(async () => {
      fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar troca" }))
    })
    expect(acoes.trocar).toHaveBeenCalledWith({ turmaId: 12, salaId: 7, aPartirDe: "2026-12-01", confirmarCapacidade: false })
    expect(acoes.alocar).not.toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith("/alocacao/turmas/12-911c-manha")
  })

  it("recusa do serviço aparece e a tela não navega", async () => {
    const acoes = acoesFalsas()
    acoes.alocar.mockResolvedValueOnce({ ok: false, motivo: "A BINF-T-02 está desativada." })
    renderPainel({ acoes })
    const dialogo = await escolherSala("BINF-T-02")
    await act(async () => {
      fireEvent.click(within(dialogo).getByRole("button", { name: "Salvar alocação" }))
    })
    expect(within(dialogo).getByRole("alert").textContent).toContain("A BINF-T-02 está desativada.")
    expect(push).not.toHaveBeenCalled()
    expect(screen.getByRole("dialog")).toBeTruthy()
  })

  it("prévia recusada mostra o motivo e não deixa gravar", async () => {
    renderPainel({ acoes: acoesFalsas({ ok: false, motivo: "A 911C Manhã já está na BINF-T-02." }) })
    const dialogo = await escolherSala("BINF-T-02")
    expect(within(dialogo).getByRole("alert").textContent).toContain("já está na BINF-T-02")
    expect(within(dialogo).getByRole("button", { name: "Salvar alocação" }).hasAttribute("disabled")).toBe(true)
  })

  it("o filtro de bloco vai para a URL, pelo id do banco", () => {
    renderPainel()
    fireEvent.click(screen.getByRole("combobox", { name: "Bloco" }))
    fireEvent.click(screen.getByRole("option", { name: "Bloco de Informática" }))
    expect(replace).toHaveBeenCalledWith("/alocacao/turmas/12-911c-manha/alocar?bloco=2", { scroll: false })
  })

  it("o bloco escolhido e a capacidade digitada antes de a URL mudar valem os dois", () => {
    // A navegação do bloco ainda não terminou (as props não mudaram): a capacidade não pode apagá-lo.
    renderPainel()
    fireEvent.click(screen.getByRole("combobox", { name: "Bloco" }))
    fireEvent.click(screen.getByRole("option", { name: "Bloco de Informática" }))
    fireEvent.change(screen.getByLabelText("Cadeiras mínimas"), { target: { value: "40" } })
    expect(replace).toHaveBeenLastCalledWith("/alocacao/turmas/12-911c-manha/alocar?bloco=2&capacidade=40", { scroll: false })
  })

  it("a capacidade mínima vai para a URL, e limpar tira os filtros", () => {
    renderPainel({ filtros: { blocoId: 2, itens: ["Projetor"] } })
    fireEvent.change(screen.getByLabelText("Cadeiras mínimas"), { target: { value: "40" } })
    expect(replace).toHaveBeenLastCalledWith(
      "/alocacao/turmas/12-911c-manha/alocar?bloco=2&capacidade=40&item=Projetor",
      { scroll: false },
    )
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }))
    expect(replace).toHaveBeenLastCalledWith("/alocacao/turmas/12-911c-manha/alocar", { scroll: false })
  })
})
