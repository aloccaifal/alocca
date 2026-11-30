import type { cadastros, vistoria } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

import { CatalogTab } from "./catalog-tab"
import { CoursesTab } from "./courses-tab"
import { OutOfClassTab } from "./out-of-class-tab"
import { SlotsTab } from "./slots-tab"

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(cleanup)

const ok = <T,>(dados: T) => ({ ok: true as const, dados })
const comDica = (ui: React.ReactNode) => render(<TooltipProvider>{ui}</TooltipProvider>)
const linhaCom = (texto: string) => screen.getAllByRole("row").find((r) => r.textContent?.includes(texto)) as HTMLElement

/** Abre o menu de ações da linha (Radix) e escolhe a opção. */
function acaoDaLinha(rotulo: string, opcao: string) {
  const gatilho = screen.getByRole("button", { name: rotulo })
  fireEvent.pointerDown(gatilho, { button: 0, ctrlKey: false })
  fireEvent.click(screen.getByRole("menuitem", { name: opcao }))
}

describe("CoursesTab: do banco", () => {
  const curso = (extra: Partial<cadastros.CursoDaLista> = {}): cadastros.CursoDaLista => ({
    id: 3,
    sigla: "DS",
    nome: "Desenvolvimento de Sistemas",
    nivel: "tecnico_integrado",
    ativo: true,
    blocoReferencia: { id: 7, sigla: "BINF", nome: "Bloco de Informática" },
    ...extra,
  })
  const blocos = [{ id: 7, sigla: "BINF", nome: "Bloco de Informática" }]
  const acoes = () => ({
    incluir: vi.fn(async () => ok(curso())),
    alterar: vi.fn(async () => ok(curso())),
    desativar: vi.fn(async () => ok(curso({ ativo: false }))),
    reativar: vi.fn(async () => ok(curso())),
  })

  it("lista os cursos com o nível, o bloco de referência e as turmas do semestre", () => {
    comDica(<CoursesTab cursos={[curso()]} turmasPorCurso={{ 3: 4 }} blocos={blocos} acoes={acoes()} onImportar={vi.fn()} />)
    const linha = linhaCom("DS")
    expect(within(linha).getByText("Técnico integrado")).toBeTruthy()
    expect(within(linha).getByText("Bloco de Informática")).toBeTruthy()
    expect(within(linha).getByText("4")).toBeTruthy()
    expect(within(linha).getByText("Ativo")).toBeTruthy()
  })

  it("Novo curso manda a sigla, o nome, o nível e o bloco ao serviço", async () => {
    const a = acoes()
    comDica(<CoursesTab cursos={[]} turmasPorCurso={{}} blocos={blocos} acoes={a} onImportar={vi.fn()} />)
    fireEvent.click(screen.getByRole("button", { name: "Novo curso" }))
    fireEvent.change(screen.getByLabelText("Sigla"), { target: { value: "ADM" } })
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Administração" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))
    await waitFor(() => expect(a.incluir).toHaveBeenCalledWith({ sigla: "ADM", nome: "Administração", nivel: "tecnico_integrado", blocoReferenciaId: null }))
  })

  it("desativar mostra a recusa do serviço", async () => {
    const a = acoes()
    a.desativar.mockResolvedValueOnce({ ok: false, motivo: "O curso tem 4 turmas no semestre 2026.1." } as never)
    comDica(<CoursesTab cursos={[curso()]} turmasPorCurso={{ 3: 4 }} blocos={blocos} acoes={a} onImportar={vi.fn()} />)
    acaoDaLinha("Ações do curso DS", "Desativar")
    expect(await screen.findByText("O curso tem 4 turmas no semestre 2026.1.")).toBeTruthy()
    expect(a.desativar).toHaveBeenCalledWith(3)
  })
})

describe("SlotsTab: do banco", () => {
  const turno = (id: number, nome: string, faixas: [string, string][]): cadastros.TurnoComFaixas => ({
    id,
    nome,
    faixas: faixas.map(([inicio, fim], i) => ({ id: id * 10 + i, ordem: i + 1, inicio, fim })),
  })
  const turnos = [turno(1, "Manhã", [["07:00", "07:50"], ["07:50", "08:40"]]), turno(3, "Noite", [["18:50", "19:40"]])]

  it("mostra as faixas padrão de cada turno e diz onde elas valem", () => {
    comDica(<SlotsTab turnos={turnos} acoes={{ salvarFaixasPadrao: vi.fn() }} />)
    expect(screen.getByText("Manhã")).toBeTruthy()
    expect(screen.getByText("18:50–19:40")).toBeTruthy()
    expect(screen.getByText("Valem para o semestre de trabalho e os seguintes. Os semestres encerrados guardam os horários que tinham.")).toBeTruthy()
  })

  it("só a última faixa pode ser removida, para as aulas não mudarem de horário", () => {
    comDica(<SlotsTab turnos={turnos} acoes={{ salvarFaixasPadrao: vi.fn() }} />)
    fireEvent.click(screen.getByRole("button", { name: "Editar a manhã" }))
    expect(screen.getAllByRole("button", { name: /Remover/ })).toHaveLength(1)
    expect(screen.getByRole("button", { name: "Remover a 2ª aula" })).toBeTruthy()
  })

  it("editar grava as faixas padrão do turno, com início e fim", async () => {
    const salvarFaixasPadrao = vi.fn(async () => ok(turno(1, "Manhã", [])))
    comDica(<SlotsTab turnos={turnos} acoes={{ salvarFaixasPadrao }} />)
    fireEvent.click(screen.getByRole("button", { name: "Editar a manhã" }))
    fireEvent.change(screen.getByLabelText("Fim da 2ª aula"), { target: { value: "08:50" } })
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }))
    await waitFor(() =>
      expect(salvarFaixasPadrao).toHaveBeenCalledWith({ turnoId: 1, faixas: [{ inicio: "07:00", fim: "07:50" }, { inicio: "07:50", fim: "08:50" }] }),
    )
  })
})

describe("OutOfClassTab: do banco", () => {
  it("lista, inclui e tira disciplinas pelo serviço", async () => {
    const acoes = { incluir: vi.fn(async () => ok({ id: 9, nome: "Artes" })), remover: vi.fn(async () => ok(undefined)) }
    comDica(<OutOfClassTab disciplinas={[{ id: 4, nome: "Educação Física" }]} acoes={acoes} onImportar={vi.fn()} />)
    fireEvent.click(screen.getByRole("button", { name: "Tirar Educação Física da lista" }))
    await waitFor(() => expect(acoes.remover).toHaveBeenCalledWith(4))
    fireEvent.change(screen.getByLabelText("Incluir disciplina"), { target: { value: "Artes" } })
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }))
    await waitFor(() => expect(acoes.incluir).toHaveBeenCalledWith("Artes"))
  })

  it("a recusa do serviço aparece", async () => {
    const acoes = { incluir: vi.fn(async () => ({ ok: false as const, motivo: "Educação Física já está na lista." })), remover: vi.fn() }
    comDica(<OutOfClassTab disciplinas={[]} acoes={acoes} onImportar={vi.fn()} />)
    fireEvent.change(screen.getByLabelText("Incluir disciplina"), { target: { value: "Educação Física" } })
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }))
    expect(await screen.findByText("Educação Física já está na lista.")).toBeTruthy()
  })
})

describe("CatalogTab: do banco", () => {
  const item = (extra: Partial<vistoria.ItemDoCatalogo> = {}): vistoria.ItemDoCatalogo => ({ id: 5, nome: "Projetor", noFormulario: true, ordem: 1, ...extra })
  const acoes = () => ({
    incluir: vi.fn(async () => ok(item())),
    renomear: vi.fn(async () => ok(item())),
    tirar: vi.fn(async () => ok(item({ noFormulario: false }))),
    devolver: vi.fn(async () => ok(item())),
  })

  it("lista os itens com a situação e as salas com o item com defeito", () => {
    comDica(<CatalogTab itens={[item(), item({ id: 6, nome: "Quadro", noFormulario: false })]} salasComDefeito={{ Projetor: 2 }} acoes={acoes()} onImportar={vi.fn()} />)
    expect(within(linhaCom("Projetor")).getByText("No formulário")).toBeTruthy()
    expect(within(linhaCom("Projetor")).getByText("2")).toBeTruthy()
    expect(within(linhaCom("Quadro")).getByText("Fora do formulário")).toBeTruthy()
  })

  it("renomear, tirar e devolver vão ao serviço pelo id", async () => {
    const a = acoes()
    comDica(<CatalogTab itens={[item(), item({ id: 6, nome: "Quadro", noFormulario: false })]} salasComDefeito={{}} acoes={a} onImportar={vi.fn()} />)
    acaoDaLinha("Ações do item Projetor", "Tirar do formulário")
    await waitFor(() => expect(a.tirar).toHaveBeenCalledWith(5))
    acaoDaLinha("Ações do item Quadro", "Voltar ao formulário")
    await waitFor(() => expect(a.devolver).toHaveBeenCalledWith(6))
    acaoDaLinha("Ações do item Projetor", "Renomear")
    fireEvent.change(screen.getByLabelText("Nome do item"), { target: { value: "Datashow" } })
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }))
    await waitFor(() => expect(a.renomear).toHaveBeenCalledWith({ id: 5, nome: "Datashow" }))
  })

  it("Novo item cadastra pelo nome", async () => {
    const a = acoes()
    comDica(<CatalogTab itens={[]} salasComDefeito={{}} acoes={a} onImportar={vi.fn()} />)
    fireEvent.click(screen.getByRole("button", { name: "Novo item" }))
    fireEvent.change(screen.getByLabelText("Nome do item"), { target: { value: "Caixa de som" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar item" }))
    await waitFor(() => expect(a.incluir).toHaveBeenCalledWith("Caixa de som"))
  })
})
