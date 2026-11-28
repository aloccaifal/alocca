import type { mapa } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

const replace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/salas/mapa",
}))

import { resumoDoMapa } from "./map-view"
import { RoomMapPanel } from "./room-map-panel"

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  cleanup()
  replace.mockClear()
})

const MANHA = { id: 1, nome: "Manhã" }
const TARDE = { id: 2, nome: "Tarde" }
const EDI = { id: 1, sigla: "EDI", nome: "Edificações" }

const celula = (turno: (typeof MANHA), parcial: Partial<mapa.CelulaDoMapa> = {}): mapa.CelulaDoMapa => ({
  turno,
  tipo: "livre",
  conteudo: "livre",
  turmas: [],
  usoFixo: null,
  destinacao: null,
  mudou: false,
  ...parcial,
})

const turmaNaCelula = (nome: string, quantidade: number | null, acima = false) => ({ id: 1, nome, curso: EDI, quantidadeConsiderada: quantidade, acimaDaCapacidade: acima })

const mapaDoSemestre = (parcial: Partial<mapa.MapaDoSemestre> = {}, turnos = [MANHA, TARDE]): mapa.MapaDoSemestre => ({
  semestre: { id: 1, codigo: "2026.1", situacao: "de_trabalho" },
  titulo: "SALAS - TURMAS - 2026.1/2026.2",
  data: "2026-03-02",
  turnos,
  blocos: [
    {
      bloco: { id: 1, sigla: "BPRI", nome: "Bloco Principal" },
      andares: [
        {
          andar: 1,
          linhas: [
            {
              sala: { id: 1, codigo: "BPRI-1-01", tipo: "convencional", capacidade: 40 },
              celulas: [
                celula(MANHA, { tipo: "turma", conteudo: "211C Manhã", turmas: [turmaNaCelula("211C Manhã", 45, true)], mudou: true }),
                celula(TARDE, { tipo: "uso_fixo", conteudo: "Coral", usoFixo: { id: 1, atividade: "Coral" } }),
              ].slice(0, turnos.length),
            },
            { sala: { id: 2, codigo: "BPRI-1-02", tipo: "convencional", capacidade: null }, celulas: turnos.map((t) => celula(t)) },
          ],
        },
      ],
    },
    {
      bloco: { id: 2, sigla: "BINF", nome: "Bloco de Informática" },
      andares: [{ andar: 1, linhas: [{ sala: { id: 3, codigo: "BINF-1-01", tipo: "laboratorio", capacidade: 30 }, celulas: turnos.map((t) => celula(t, { tipo: "laboratorio", conteudo: "laboratório" })) }] }],
    },
  ],
  turmasSemSala: [{ id: 7, nome: "911C Manhã", curso: EDI, turno: MANHA }],
  situacao: "com_mudancas",
  ultimaVersao: { id: 3, numero: 3, divulgadaEm: "2026-03-02T12:00:00.000Z", divulgadaPor: { id: 1, nome: "Marina Costa" }, observacao: null },
  mudancasDesdeADivulgacao: [{ sala: { id: 1, codigo: "BPRI-1-01" }, turno: MANHA, antes: "livre", depois: "211C Manhã" }],
  ...parcial,
})

const versoes: mapa.VersaoDoMapa[] = [
  { id: 3, numero: 3, divulgadaEm: "2026-03-02T12:00:00.000Z", divulgadaPor: { id: 1, nome: "Marina Costa" }, observacao: "Enviada à D.E", vigente: true, mudancas: [{} as mapa.MudancaDoMapa, {} as mapa.MudancaDoMapa] },
  { id: 1, numero: 1, divulgadaEm: "2026-02-05T12:00:00.000Z", divulgadaPor: { id: 2, nome: "Paulo Lima" }, observacao: null, vigente: false, mudancas: [] },
]

const opcoes = {
  blocos: [
    { id: 1, sigla: "BPRI", nome: "Bloco Principal" },
    { id: 2, sigla: "BINF", nome: "Bloco de Informática" },
  ],
  cursos: [EDI, { id: 2, sigla: "DS", nome: "Desenvolvimento de Sistemas" }],
  turnos: [MANHA, TARDE],
}

function desenhar({
  m = mapaDoSemestre(),
  filtros = {},
  marcarVersao = <button>Marcar versão</button> as React.ReactNode,
  semOpcoes = false,
} = {}) {
  render(
    <RoomMapPanel
      mapa={m}
      versoes={versoes}
      filtros={filtros}
      opcoes={semOpcoes ? null : opcoes}
      resumo={resumoDoMapa(m)}
      marcarVersao={marcarVersao}
    />,
  )
}

describe("RoomMapPanel: do banco", () => {
  it("mostra o título do mapa, o escopo e a situação em relação à última versão", () => {
    desenhar()
    expect(screen.getByText("SALAS - TURMAS - 2026.1/2026.2")).toBeTruthy()
    expect(screen.getByText(/versão 3 divulgada em 02\/03\/2026/)).toBeTruthy()
    expect(screen.getAllByText(/1 mudança desde a versão 3 ainda não divulgada/).length).toBeGreaterThan(0)
  })

  it("agrupa as salas por bloco, com o texto de cada turno vindo do serviço", () => {
    desenhar()
    expect(screen.getByText("Bloco Principal")).toBeTruthy()
    expect(screen.getByText("Bloco de Informática")).toBeTruthy()
    const linha = screen.getByText("BPRI-1-01").closest("tr") as HTMLElement
    expect(within(linha).getByText("211C")).toBeTruthy()
    expect(within(linha).getByText("Coral")).toBeTruthy()
    expect(within(screen.getByText("BINF-1-01").closest("tr") as HTMLElement).getAllByText("laboratório")).toHaveLength(2)
  })

  it("sala sem capacidade informada mostra ?", () => {
    desenhar()
    expect(within(screen.getByText("BPRI-1-02").closest("tr") as HTMLElement).getByText("?")).toBeTruthy()
  })

  it("a célula que mudou desde a última versão vem marcada", () => {
    desenhar()
    expect(screen.getAllByLabelText("mudou desde a última versão")).toHaveLength(1)
  })

  it("lista as turmas sem sala com o link da alocação pelo id do banco", () => {
    desenhar()
    const aviso = screen.getByText("Turmas sem sala de referência").closest("[role=alert],div") as HTMLElement
    const link = within(aviso.parentElement as HTMLElement).getByRole("link", { name: "911C" })
    expect(link.getAttribute("href")).toBe("/alocacao/turmas/7-911c-manha/alocar")
  })

  it("escolher o bloco vai para a URL pelo id", () => {
    desenhar()
    fireEvent.click(screen.getByRole("combobox", { name: "Bloco" }))
    fireEvent.click(screen.getByRole("option", { name: "Bloco de Informática" }))
    expect(replace).toHaveBeenLastCalledWith("/salas/mapa?bloco=2", { scroll: false })
  })

  it("escolher o turno vai para a URL pelo id", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Tarde" }))
    expect(replace).toHaveBeenLastCalledWith("/salas/mapa?turno=2", { scroll: false })
  })

  it("os filtros pedidos em seguida valem os dois", () => {
    desenhar()
    fireEvent.click(screen.getByRole("combobox", { name: "Bloco" }))
    fireEvent.click(screen.getByRole("option", { name: "Bloco de Informática" }))
    fireEvent.click(screen.getByRole("button", { name: "Tarde" }))
    expect(replace).toHaveBeenLastCalledWith("/salas/mapa?bloco=2&turno=2", { scroll: false })
  })

  it("Todos tira o filtro de turno da URL", () => {
    desenhar({ filtros: { turnoId: 2 }, m: mapaDoSemestre({}, [TARDE]) })
    fireEvent.click(screen.getByRole("button", { name: "Todos" }))
    expect(replace).toHaveBeenLastCalledWith("/salas/mapa", { scroll: false })
  })

  it("com um turno escolhido mostra a turma, o curso, os alunos e a observação", () => {
    desenhar({ filtros: { turnoId: 1 }, m: mapaDoSemestre({}, [MANHA]) })
    expect(screen.getByRole("columnheader", { name: "Alunos considerados" })).toBeTruthy()
    const linha = screen.getByText("BPRI-1-01").closest("tr") as HTMLElement
    expect(within(linha).getByText("Edificações")).toBeTruthy()
    expect(within(linha).getByText("45")).toBeTruthy()
    expect(within(linha).getByText("Acima da capacidade")).toBeTruthy()
  })

  it("lista as versões do semestre, a vigente marcada", () => {
    desenhar()
    expect(screen.getByText("Versão 3")).toBeTruthy()
    expect(screen.getByText("vigente")).toBeTruthy()
    expect(screen.getByText("Enviada à D.E")).toBeTruthy()
    expect(screen.getByText(/Paulo Lima · 0 mudanças|Paulo Lima · Sem comparação/)).toBeTruthy()
  })

  it("Exportar abre o diálogo", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Exportar" }))
    expect(screen.getByRole("heading", { name: "Exportar o mapa de salas" })).toBeTruthy()
  })

  it("leva ao histórico de versões e às placas", () => {
    desenhar()
    expect(screen.getByRole("link", { name: "Versões" }).getAttribute("href")).toBe("/salas/mapa/versoes")
    expect(screen.getByRole("link", { name: "Placas das salas" }).getAttribute("href")).toBe("/salas/mapa/placas")
  })

  it("põe o botão de divulgar que a página montou", () => {
    desenhar()
    expect(screen.getByRole("button", { name: "Marcar versão" })).toBeTruthy()
  })

  it("sem sala no filtro, diz isso", () => {
    desenhar({ m: mapaDoSemestre({ blocos: [], turmasSemSala: [] }) })
    expect(screen.getByText(/Nenhuma sala com esses filtros/)).toBeTruthy()
  })

  it("o marcador de mudança também aparece com um turno só escolhido", () => {
    desenhar({ filtros: { turnoId: 1 }, m: mapaDoSemestre({}, [MANHA]) })
    const linha = screen.getByText("BPRI-1-01").closest("tr") as HTMLElement
    expect(within(linha).getByLabelText("mudou desde a última versão")).toBeTruthy()
    expect(within(screen.getByText("BPRI-1-02").closest("tr") as HTMLElement).queryByLabelText("mudou desde a última versão")).toBeNull()
  })

  it("sem as opções dos filtros (sem permissão nos cadastros), o mapa aparece e os filtros ficam de fora", () => {
    desenhar({ semOpcoes: true })
    expect(screen.getByText("BPRI-1-01")).toBeTruthy()
    expect(screen.getByText(/Os filtros precisam de acesso aos cadastros/)).toBeTruthy()
    expect(screen.queryByRole("combobox", { name: "Bloco" })).toBeNull()
    expect(screen.queryByRole("group", { name: "Turno" })).toBeNull()
  })
})

describe("RoomMapPanel: paginação", () => {
  it("as salas além da primeira página continuam ao alcance", () => {
    const linhas = Array.from({ length: 26 }, (_, i) => ({
      sala: { id: 100 + i, codigo: `BTST-1-${String(i + 1).padStart(2, "0")}`, tipo: "convencional" as const, capacidade: 40 },
      celulas: [celula(MANHA), celula(TARDE)],
    }))
    desenhar({ m: mapaDoSemestre({ blocos: [{ bloco: { id: 9, sigla: "BTST", nome: "Bloco de Teste" }, andares: [{ andar: 1, linhas }] }] }) })
    expect(screen.queryByText("BTST-1-26")).toBeNull()
    expect(screen.getByText("1–25 de 26")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" }))
    expect(screen.getByText("BTST-1-26")).toBeTruthy()
    expect(screen.getByText("26 salas no escopo")).toBeTruthy()
  })

  it("com mais salas por página, o seletor continua para voltar", async () => {
    const linhas = Array.from({ length: 26 }, (_, i) => ({
      sala: { id: 100 + i, codigo: `BTST-1-${String(i + 1).padStart(2, "0")}`, tipo: "convencional" as const, capacidade: 40 },
      celulas: [celula(MANHA), celula(TARDE)],
    }))
    desenhar({ m: mapaDoSemestre({ blocos: [{ bloco: { id: 9, sigla: "BTST", nome: "Bloco de Teste" }, andares: [{ andar: 1, linhas }] }] }) })
    fireEvent.click(screen.getByRole("combobox", { name: "Linhas por página" }))
    fireEvent.click(await screen.findByRole("option", { name: "50" }))
    expect(screen.getByText("BTST-1-26")).toBeTruthy()
    expect(screen.getByRole("combobox", { name: "Linhas por página" })).toBeTruthy()
  })
})
