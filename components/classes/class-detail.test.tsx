import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import type { alocacao } from "@aloca/contracts"

import type { AcoesDaTurma } from "./acoes"
import { ClassDetail } from "./class-detail"
import type { SalaParaEscolha } from "./class-data-dialogs"
import { aulaDaTurma, faixasDaManha, faixasDaTarde, turmaDetalhada, turnosComFaixas } from "./fixture-turmas"

const replace = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }))

afterEach(() => {
  cleanup()
  replace.mockReset()
})

beforeAll(() => {
  // O Select do Radix usa o que o jsdom não tem.
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false)
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  HTMLElement.prototype.scrollIntoView = vi.fn()
})

/** As salas ativas como a página as lê do cadastro. */
const salas: SalaParaEscolha[] = [
  { id: 1, codigo: "BPRI-1-24", capacidade: 40, tipo: "convencional", nomeNoHorario: null },
  { id: 7, codigo: "BPRI-1-30", capacidade: 30, tipo: "convencional", nomeNoHorario: null },
  { id: 2, codigo: "LAB-INF-1", capacidade: 30, tipo: "laboratorio", nomeNoHorario: "Lab. Informática 1" },
]

const ok = <T,>(dados: T) => ({ ok: true as const, dados })

/** A prévia do ajuste sem data: `desde` é a primeira data em que ele pode valer. */
const previaDoAjuste = (desde = "2026-08-03"): Awaited<ReturnType<AcoesDaTurma["previaDoAjuste"]>> =>
  ok({
    sala: { id: 7, codigo: "BPRI-1-30", capacidade: 30 },
    salaAnterior: null,
    desde,
    recebem: [],
    semSala: [],
    mantidas: [],
    capacidade: { quantidade: 35, capacidade: 30, situacao: "acima" },
    precisaConfirmar: true,
    avisos: [],
    tambemEm: null,
  })

/** Uma sala avaliada para o ajuste, como o serviço a manda (RF043). */
function candidata(id: number, codigo: string, capacidade: number | null, motivo: string[], impedimentos: string[] = []): alocacao.SalaCandidata {
  return {
    sala: { id, codigo, bloco: { id: 1, sigla: codigo.slice(0, 4) }, tipo: "convencional", capacidade },
    livres: 1,
    total: 1,
    doBloco: false,
    cabe: false,
    sobra: false,
    destinada: false,
    anterior: false,
    defeitos: [],
    impedimentos,
    motivo,
  }
}

/** As salas para o ajuste, na ordem das sugestões (RN29); a BPRI-1-24 é a sala de referência da turma. */
const salasDoAjuste = (): Awaited<ReturnType<AcoesDaTurma["salasParaAjuste"]>> =>
  ok({
    quantidadeConsiderada: 35,
    picoDefinidoPor: null,
    aulasNaSala: 1,
    sugestoes: [
      candidata(9, "BINF-T-02", 40, ["livre em todas as faixas", "do bloco do curso", "cabe 35 em 40 cadeiras"]),
      candidata(7, "BPRI-1-30", 30, ["livre em todas as faixas", "fora do bloco do curso", "35 alunos para 30 cadeiras"]),
      candidata(1, "BPRI-1-24", 40, ["livre em todas as faixas", "fora do bloco do curso", "cabe 35 em 40 cadeiras"]),
      candidata(8, "BINF-1-05", 40, ["livre em 0 de 1 aulas", "do bloco do curso", "cabe 35 em 40 cadeiras"]),
    ],
    foraDasSugestoes: [candidata(5, "BPRI-1-17", 40, ["livre em todas as faixas"], ["uso fixo no turno: Monitoria de Física"])],
    avisos: [],
  })

/** Ações que gravam e dão certo; o teste troca a que importa. */
function acoesFalsas(parcial: Partial<AcoesDaTurma> = {}): AcoesDaTurma {
  return {
    registrarEstimativa: vi.fn(async () => ok(turmaDetalhada())),
    ajustarSalaDaDisciplina: vi.fn(async () => ok({ turma: turmaDetalhada(), semSala: [], tambemEm: null })),
    previaDoAjuste: vi.fn(async () => previaDoAjuste()),
    salasParaAjuste: vi.fn(async () => salasDoAjuste()),
    salvarAula: vi.fn(async () => ok({ motivoSemSala: null })),
    excluirAula: vi.fn(async () => ok(undefined)),
    alterarDisciplina: vi.fn(async () => ok(turmaDetalhada())),
    excluirDisciplina: vi.fn(async () => ok(turmaDetalhada())),
    alterarTurma: vi.fn(async () => ok({ href: "/alocacao/turmas/12-211d-manha" })),
    excluirTurma: vi.fn(async () => ok(undefined)),
    historicoDaTurma: vi.fn(async () => ok({ itens: [], total: 0, pagina: 1, porPagina: 50 })),
    ...parcial,
  }
}

/** Os cursos ativos como a página os lê. */
const cursos = [
  { id: 1, sigla: "DS", nome: "Desenvolvimento de Sistemas" },
  { id: 2, sigla: "EDI", nome: "Edificações" },
]

const renderDetalhe = (turma = turmaDetalhada(), acoes = acoesFalsas()) =>
  render(
    <ClassDetail turma={turma} faixas={faixasDaManha} turnos={turnosComFaixas} salas={salas} cursos={cursos} acoes={acoes} />,
  )

const dialogo = () => screen.getByRole("dialog")
const dataDoAjuste = () => within(dialogo()).getByLabelText("A partir de") as HTMLInputElement

const celulasGrade = () => [...document.querySelectorAll("[data-aula]")].map((el) => el.textContent?.trim())

/** Uma faixa da grade: "Quinta-2". */
const celula = (chave: string) => {
  const el = document.querySelector(`[data-aula="${chave}"]`)
  if (!el) throw new Error(`faixa ${chave} não está na grade`)
  return el as HTMLElement
}

const cardDisciplinas = () =>
  screen.getByRole("heading", { name: "Disciplinas e salas" }).closest("[data-slot=card]") as HTMLElement

/** A linha da disciplina na tabela de disciplinas e salas. */
const linhaDe = (disciplina: string) => within(cardDisciplinas()).getByText(disciplina).closest("tr") as HTMLElement

describe("DetalheTurma", () => {
  it("mostra a grade e a sala vindas do banco", () => {
    renderDetalhe(turmaDetalhada({ salaReferencia: { id: 1, codigo: "BPRI-1-24", capacidade: 40 } }))
    expect(screen.getAllByText("BPRI-1-24").length).toBeGreaterThan(0)
  })

  it("titula a turma pelo código, sem o turno do nome", () => {
    renderDetalhe()
    expect(screen.getByRole("heading", { level: 1, name: /211C · Desenvolvimento de Sistemas/ })).toBeTruthy()
    expect(screen.getByText(/Manhã · semestre 2026.1/)).toBeTruthy()
  })

  it("mostra a sala de referência, as cadeiras e a situação", () => {
    renderDetalhe()
    // A sala aparece no card de dados, na grade e nas disciplinas.
    expect(screen.getAllByText("BPRI-1-24").length).toBeGreaterThan(1)
    expect(screen.getByText("40 cadeiras")).toBeTruthy()
    expect(screen.getByText("Alocada")).toBeTruthy()
  })

  it("mostra a turma sem sala como sem sala, não em branco", () => {
    renderDetalhe(turmaDetalhada({ salaReferencia: null, situacao: "sem_sala" }))
    expect(screen.getByText("Sem sala")).toBeTruthy()
    expect(screen.getAllByText("sem sala").length).toBeGreaterThan(0)
  })

  it("desenha uma faixa por dia e faixa do turno", () => {
    renderDetalhe()
    const celulas = celulasGrade()
    expect(celulas).toHaveLength(30)
    // Biologia ocupa duas faixas na segunda, Programação Web duas na terça,
    // Educação Física duas na quarta e Física uma na quinta.
    expect(celulas.filter((c) => c?.includes("Aula vaga"))).toHaveLength(23)
  })

  it("põe a primeira aula da semana na sala de referência", () => {
    renderDetalhe()
    expect(celulasGrade()[0]).toBe("BiologiaBPRI-1-24")
    expect(celula("Segunda-1").textContent).toBe("BiologiaBPRI-1-24")
  })

  it("escreve laboratório, fora da sala e sem sala na grade", () => {
    renderDetalhe()
    expect(celula("Terça-1").textContent).toBe("Programação WebLAB-INF-1")
    expect(celula("Quarta-5").textContent).toBe("Educação Físicafora da sala")
    expect(celula("Quinta-2").textContent).toBe("Físicasem sala")
  })

  it("rotula as linhas da grade com as faixas do turno", () => {
    renderDetalhe()
    expect(screen.getByText("9h50")).toBeTruthy()
  })

  it("conta as aulas da semana", () => {
    renderDetalhe()
    const campo = screen.getByText("Aulas na semana").parentElement
    expect(campo?.textContent).toBe("Aulas na semana4")
  })

  it("lista as aulas sem sala da turma", () => {
    renderDetalhe()
    const card = screen.getByRole("heading", { name: "Aulas sem sala" }).closest("[data-slot=card]") as HTMLElement
    expect(within(card).getByText("Física")).toBeTruthy()
    expect(within(card).getByText("Quinta, 7h50")).toBeTruthy()
    expect(within(card).getByRole("link", { name: "Encaixar" }).getAttribute("href")).toBe("/alocacao/encaixes?aula=103")
  })

  it("diz quando a turma não tem aula sem sala", () => {
    renderDetalhe(
      turmaDetalhada({
        disciplinas: [
          { id: 10, disciplina: { id: 1, nome: "Biologia" }, docentes: [], quantidadeAlunos: null, aulas: [aulaDaTurma(100, 1, [1])] },
        ],
      }),
    )
    expect(screen.getByText("Nenhuma aula sem sala nesta turma.")).toBeTruthy()
  })

  it("lista as disciplinas com docente, sala e origem", () => {
    renderDetalhe()
    expect(within(linhaDe("Biologia")).getByText("Ana Lima")).toBeTruthy()
    expect(within(linhaDe("Biologia")).getByText("BPRI-1-24")).toBeTruthy()
    expect(within(linhaDe("Programação Web")).getByText("Horário oficial")).toBeTruthy()
    expect(within(linhaDe("Educação Física")).getByText("fora da sala")).toBeTruthy()
  })

  it("só oferece Ajustar sala onde a disciplina usa a sala da turma", () => {
    renderDetalhe()
    expect(within(linhaDe("Biologia")).getByRole("button", { name: "Ajustar sala" })).toBeTruthy()
    expect(within(linhaDe("Programação Web")).queryByRole("button", { name: "Ajustar sala" })).toBeNull()
    expect(within(linhaDe("Educação Física")).queryByRole("button", { name: "Ajustar sala" })).toBeNull()
  })

  it("leva Voltar de volta à lista", () => {
    renderDetalhe()
    expect(screen.getByRole("link", { name: /Voltar/ }).getAttribute("href")).toBe("/alocacao/turmas")
  })

  it("manda a troca de sala para a tela de alocação, pela URL do id", () => {
    renderDetalhe()
    expect(screen.getByRole("link", { name: "Trocar sala" }).getAttribute("href")).toBe("/alocacao/turmas/12-211c-manha/alocar")
  })

  it("chama a ação de Alocar sala quando a turma não tem sala", () => {
    renderDetalhe(turmaDetalhada({ salaReferencia: null, situacao: "sem_sala" }))
    expect(screen.getByRole("link", { name: "Alocar sala" }).getAttribute("href")).toBe("/alocacao/turmas/12-211c-manha/alocar")
  })

  it("diz que falta a estimativa em vez de mostrar zero", () => {
    renderDetalhe(turmaDetalhada({ estimativaAlunos: null, quantidadeConsiderada: null, situacao: "sem_estimativa" }))
    expect(screen.getByText("sem estimativa")).toBeTruthy()
    expect(screen.getByText("ainda não definida")).toBeTruthy()
  })

  it("nomeia a turma de origem quando há uma", () => {
    renderDetalhe(turmaDetalhada({ turmaOrigem: { id: 3, nome: "111C Manhã", semestre: "2025.2", salaReferencia: null } }))
    expect(screen.getByText("111C Manhã")).toBeTruthy()
  })

  it("distingue a turma de ingresso da que continua", () => {
    renderDetalhe(turmaDetalhada({ deIngresso: true }))
    expect(screen.getByText("turma nova neste semestre")).toBeTruthy()
    cleanup()
    renderDetalhe()
    expect(screen.getByText("continua de semestre anterior")).toBeTruthy()
  })

  it("não mostra o bloco que a turma do banco não traz", () => {
    renderDetalhe()
    expect(screen.queryByText("Bloco de referência do curso")).toBeNull()
  })

  it("mostra a origem do cadastro", () => {
    renderDetalhe(turmaDetalhada({ origemCadastro: "manual" }))
    expect(screen.getByText("inclusão manual")).toBeTruthy()
  })
})

describe("DetalheTurma grava pelas ações", () => {
  it("cada controle que grava abre o seu diálogo", () => {
    renderDetalhe()
    const abre = (botao: HTMLElement, titulo: RegExp) => {
      fireEvent.click(botao)
      expect(within(dialogo()).getByRole("heading", { name: titulo })).toBeTruthy()
      fireEvent.click(within(dialogo()).getByRole("button", { name: "Cancelar" }))
      expect(screen.queryByRole("dialog")).toBeNull()
    }
    abre(screen.getByRole("button", { name: "Editar" }), /Estimativa de alunos da 211C/)
    abre(screen.getByRole("button", { name: "Incluir aula" }), /Incluir aula na 211C/)
    abre(within(linhaDe("Biologia")).getByRole("button", { name: "Ajustar sala" }), /Ajustar sala de Biologia/)
    abre(within(linhaDe("Física")).getByRole("button", { name: "Alterar" }), /^Física$/)
    abre(celula("Segunda-1"), /Aula de Biologia/)
    abre(celula("Sexta-6"), /Incluir aula na 211C/)
  })

  it("nada que grava fica desativado com as ações", () => {
    renderDetalhe()
    for (const botao of document.querySelectorAll<HTMLElement>("button[data-aula]")) expect(botao.getAttribute("aria-disabled")).toBeNull()
    expect(screen.queryByRole("note")).toBeNull()
  })

  it("estimativa direta chama registrarEstimativa no modo direta", async () => {
    const acoes = acoesFalsas()
    renderDetalhe(turmaDetalhada({ id: 3 }), acoes)
    fireEvent.click(screen.getByRole("button", { name: "Editar" }))
    fireEvent.change(within(dialogo()).getByLabelText("Estimativa de alunos"), { target: { value: "32" } })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(acoes.registrarEstimativa).toHaveBeenCalledWith({ modo: "direta", turmaId: 3, alunos: 32 })
  })

  it("turma de ingresso estima pelas vagas ofertadas", async () => {
    const acoes = acoesFalsas()
    renderDetalhe(turmaDetalhada({ id: 3, deIngresso: true, vagasOfertadas: 40 }), acoes)
    fireEvent.click(screen.getByRole("button", { name: "Editar" }))
    expect((within(dialogo()).getByLabelText("Vagas ofertadas") as HTMLInputElement).value).toBe("40")
    fireEvent.change(within(dialogo()).getByLabelText("Vagas ofertadas"), { target: { value: "45" } })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    await waitFor(() => expect(acoes.registrarEstimativa).toHaveBeenCalledWith({ modo: "ingresso", turmaId: 3, vagas: 45 }))
  })

  it("turma de ingresso também aceita o número direto", async () => {
    const acoes = acoesFalsas()
    renderDetalhe(turmaDetalhada({ id: 3, deIngresso: true }), acoes)
    fireEvent.click(screen.getByRole("button", { name: "Editar" }))
    fireEvent.click(within(dialogo()).getByRole("radio", { name: /Número de alunos/ }))
    fireEvent.change(within(dialogo()).getByLabelText("Estimativa de alunos"), { target: { value: "38" } })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    await waitFor(() => expect(acoes.registrarEstimativa).toHaveBeenCalledWith({ modo: "direta", turmaId: 3, alunos: 38 }))
  })

  it("a estimativa que termina de gravar depois de o diálogo fechar não fecha a aula aberta em seguida", async () => {
    let terminar: (r: Awaited<ReturnType<AcoesDaTurma["registrarEstimativa"]>>) => void = () => {}
    const registrar = vi.fn<AcoesDaTurma["registrarEstimativa"]>(() => new Promise((resolve) => (terminar = resolve)))
    renderDetalhe(turmaDetalhada(), acoesFalsas({ registrarEstimativa: registrar }))
    fireEvent.click(screen.getByRole("button", { name: "Editar" }))
    fireEvent.change(within(dialogo()).getByLabelText("Estimativa de alunos"), { target: { value: "32" } })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    // Cancela enquanto grava e abre uma aula.
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Cancelar" }))
    fireEvent.click(celula("Quinta-6"))
    expect(within(dialogo()).getByRole("heading", { name: /Incluir aula/ })).toBeTruthy()
    await act(async () => {
      terminar(ok(turmaDetalhada()))
    })
    expect(within(dialogo()).getByRole("heading", { name: /Incluir aula/ })).toBeTruthy()
  })

  it("avisa que a turma sem estimativa entra nas pendências", () => {
    renderDetalhe(turmaDetalhada({ estimativaAlunos: null, quantidadeConsiderada: null, situacao: "sem_estimativa" }))
    expect(screen.getByText("Sem estimativa de alunos, a turma entra nas pendências.")).toBeTruthy()
    cleanup()
    renderDetalhe()
    fireEvent.click(screen.getByRole("button", { name: "Editar" }))
    expect(within(dialogo()).getByText("Sem estimativa de alunos, a turma entra nas pendências.")).toBeTruthy()
  })

  it("recusa da estimativa fica no diálogo", async () => {
    renderDetalhe(turmaDetalhada(), acoesFalsas({ registrarEstimativa: vi.fn(async () => ({ ok: false as const, motivo: "Semestre encerrado." })) }))
    fireEvent.click(screen.getByRole("button", { name: "Editar" }))
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    expect(await within(dialogo()).findByText("Semestre encerrado.")).toBeTruthy()
  })

  it("aula que fica sem sala avisa o motivo do serviço", async () => {
    const acoes = acoesFalsas({ salvarAula: vi.fn(async () => ok({ motivoSemSala: "sala_ocupada" as const })) })
    renderDetalhe(turmaDetalhada(), acoes)
    fireEvent.click(celula("Quinta-6"))
    fireEvent.change(within(dialogo()).getByLabelText("Disciplina"), { target: { value: "física" } })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Incluir aula" }))
    expect(await screen.findByText(/Sala de referência ocupada/)).toBeTruthy()
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(acoes.salvarAula).toHaveBeenCalledWith(
      expect.objectContaining({ turmaId: 12, disciplinaTurmaId: 13, diaSemana: 4, faixaIds: [46], laboratorioNoHorario: null }),
    )
  })

  it("aula de disciplina nova leva o nome e os docentes", async () => {
    const acoes = acoesFalsas()
    renderDetalhe(turmaDetalhada(), acoes)
    fireEvent.click(screen.getByRole("button", { name: "Incluir aula" }))
    fireEvent.change(within(dialogo()).getByLabelText("Disciplina"), { target: { value: "Robótica" } })
    fireEvent.change(within(dialogo()).getByLabelText(/Docente/), { target: { value: "Ana Lima / Caio Reis" } })
    fireEvent.click(within(dialogo()).getByRole("button", { name: /3ª/ }))
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Incluir aula" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    const proposta = vi.mocked(acoes.salvarAula).mock.calls[0][0]
    expect(proposta).toMatchObject({ turmaId: 12, disciplina: "Robótica", docentes: ["Ana Lima", "Caio Reis"], diaSemana: 1, faixaIds: [43] })
    expect(proposta.disciplinaTurmaId).toBeUndefined()
  })

  it("aula aberta da grade traz as faixas dela e grava como alteração", async () => {
    const acoes = acoesFalsas()
    renderDetalhe(turmaDetalhada(), acoes)
    fireEvent.click(celula("Segunda-2"))
    expect(within(dialogo()).getByRole("button", { name: /1ª/ }).getAttribute("aria-pressed")).toBe("true")
    expect(within(dialogo()).getByRole("button", { name: /2ª/ }).getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(within(dialogo()).getByRole("button", { name: /3ª/ }))
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    await waitFor(() =>
      expect(acoes.salvarAula).toHaveBeenCalledWith(expect.objectContaining({ aulaId: 100, disciplinaTurmaId: 10, diaSemana: 1, faixaIds: [41, 42, 43] })),
    )
  })

  it("RF023: a aula aberta da grade troca de laboratório e grava como alteração, com o laboratório novo", async () => {
    // O laboratório novo está ocupado na faixa: a aula fica sem sala, e o aviso diz que é o laboratório.
    const acoes = acoesFalsas({ salvarAula: vi.fn(async () => ok({ motivoSemSala: "sala_ocupada" as const })) })
    renderDetalhe(turmaDetalhada(), acoes)
    fireEvent.click(celula("Segunda-2"))
    fireEvent.click(within(dialogo()).getByRole("combobox", { name: "Onde ocorre" }))
    fireEvent.click(screen.getByRole("option", { name: "Laboratório LAB-INF-1 · 30 cadeiras" }))
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    await waitFor(() =>
      expect(acoes.salvarAula).toHaveBeenCalledWith(
        expect.objectContaining({ aulaId: 100, disciplinaTurmaId: 10, diaSemana: 1, laboratorioNoHorario: "Lab. Informática 1" }),
      ),
    )
    expect(await screen.findByText(/ficou sem sala: Laboratório LAB-INF-1 ocupado/)).toBeTruthy()
  })

  it("aula aberta sem mudança não grava: Salvar fica desativado", () => {
    const acoes = acoesFalsas()
    renderDetalhe(turmaDetalhada(), acoes)
    fireEvent.click(celula("Segunda-2"))
    expect(within(dialogo()).getByRole("button", { name: "Salvar" }).hasAttribute("disabled")).toBe(true)
    fireEvent.click(within(dialogo()).getByRole("button", { name: /3ª/ }))
    expect(within(dialogo()).getByRole("button", { name: "Salvar" }).hasAttribute("disabled")).toBe(false)
    fireEvent.click(within(dialogo()).getByRole("button", { name: /3ª/ }))
    expect(within(dialogo()).getByRole("button", { name: "Salvar" }).hasAttribute("disabled")).toBe(true)
    expect(acoes.salvarAula).not.toHaveBeenCalled()
  })

  it("ação que não responde mostra a falha e libera o botão", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    renderDetalhe(turmaDetalhada(), acoesFalsas({ salvarAula: vi.fn(async () => Promise.reject(new Error("servidor fora"))) }))
    fireEvent.click(celula("Quinta-6"))
    fireEvent.change(within(dialogo()).getByLabelText("Disciplina"), { target: { value: "Biologia" } })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Incluir aula" }))
    expect(await within(dialogo()).findByText("Falha ao gravar no banco.")).toBeTruthy()
    expect(within(dialogo()).getByRole("button", { name: "Incluir aula" }).hasAttribute("disabled")).toBe(false)
  })

  it("recusa do serviço ao salvar a aula fica no diálogo", async () => {
    renderDetalhe(turmaDetalhada(), acoesFalsas({ salvarAula: vi.fn(async () => ({ ok: false as const, motivo: "A turma já tem aula de Física na quinta-feira nessa faixa." })) }))
    fireEvent.click(celula("Quinta-6"))
    fireEvent.change(within(dialogo()).getByLabelText("Disciplina"), { target: { value: "Biologia" } })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Incluir aula" }))
    expect(await within(dialogo()).findByText(/já tem aula de Física/)).toBeTruthy()
  })

  it("não deixa incluir aula sem disciplina", () => {
    renderDetalhe()
    fireEvent.click(celula("Quinta-6"))
    expect(within(dialogo()).getByRole("button", { name: "Incluir aula" }).hasAttribute("disabled")).toBe(true)
  })

  it("exclui a aula aberta", async () => {
    const acoes = acoesFalsas()
    renderDetalhe(turmaDetalhada(), acoes)
    fireEvent.click(celula("Quinta-2"))
    fireEvent.click(within(dialogo()).getByRole("button", { name: /Excluir aula/ }))
    // O primeiro clique só pergunta: a aula sai do banco.
    expect(acoes.excluirAula).not.toHaveBeenCalled()
    expect(within(dialogo()).getByText(/apaga a aula da grade/)).toBeTruthy()
    fireEvent.click(within(dialogo()).getByRole("button", { name: /Confirmar exclusão/ }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(acoes.excluirAula).toHaveBeenCalledWith(103)
  })

  it("ajusta a sala da disciplina pelo id da sala, a partir da primeira data que a prévia deu", async () => {
    const acoes = acoesFalsas()
    renderDetalhe(turmaDetalhada(), acoes)
    fireEvent.click(within(linhaDe("Biologia")).getByRole("button", { name: "Ajustar sala" }))
    fireEvent.click(within(dialogo()).getByRole("combobox", { name: "Sala" }))
    fireEvent.click(screen.getByRole("option", { name: /BPRI-1-30/ }))
    await waitFor(() => expect(dataDoAjuste().value).toBe("2026-08-03"))
    expect(dataDoAjuste().min).toBe("2026-08-03")
    expect(acoes.previaDoAjuste).toHaveBeenCalledWith({ disciplinaTurmaId: 10, salaId: 7 })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(acoes.ajustarSalaDaDisciplina).toHaveBeenCalledWith({ disciplinaTurmaId: 10, salaId: 7, aPartirDe: "2026-08-03", confirmarCapacidade: false })
  })

  it("RF043: o ajuste lista as salas na ordem das sugestões, com o motivo da posição, e as de fora à parte", async () => {
    const acoes = acoesFalsas()
    renderDetalhe(turmaDetalhada(), acoes)
    fireEvent.click(within(linhaDe("Biologia")).getByRole("button", { name: "Ajustar sala" }))
    await waitFor(() => expect(acoes.salasParaAjuste).toHaveBeenCalledWith({ disciplinaTurmaId: 10 }))
    expect(await within(dialogo()).findByText(/As salas vêm na ordem das sugestões: livre em todas as faixas, do bloco do curso, com cadeiras para 35 alunos\./)).toBeTruthy()
    fireEvent.click(within(dialogo()).getByRole("combobox", { name: "Sala" }))
    // A ordem é a do serviço (RN29), sem a sala de referência da turma, que é a primeira opção.
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Sala de referência (BPRI-1-24)",
      "1. BINF-T-02 · 40 cadeiras",
      "2. BPRI-1-30 · 30 cadeiras",
      "3. BINF-1-05 · 40 cadeiras",
      "BPRI-1-17 · 40 cadeiras",
    ])
    expect(screen.getByRole("group", { name: "Fora das sugestões" })).toBeTruthy()
    fireEvent.click(screen.getByRole("option", { name: "2. BPRI-1-30 · 30 cadeiras" }))
    expect(
      within(dialogo()).getByText("2ª sugestão: livre em todas as faixas · fora do bloco do curso · 35 alunos para 30 cadeiras."),
    ).toBeTruthy()
    fireEvent.click(within(dialogo()).getByRole("combobox", { name: "Sala" }))
    fireEvent.click(screen.getByRole("option", { name: "BPRI-1-17 · 40 cadeiras" }))
    expect(within(dialogo()).getByText("Fora das sugestões: uso fixo no turno: Monitoria de Física.")).toBeTruthy()
  })

  it("RF086: o ajuste a partir de 15/03 manda a data escolhida; antes dela, as aulas ficam na sala de antes", async () => {
    const acoes = acoesFalsas({ previaDoAjuste: vi.fn(async () => previaDoAjuste("2026-03-02")) })
    renderDetalhe(turmaDetalhada(), acoes)
    fireEvent.click(within(linhaDe("Biologia")).getByRole("button", { name: "Ajustar sala" }))
    fireEvent.click(within(dialogo()).getByRole("combobox", { name: "Sala" }))
    fireEvent.click(screen.getByRole("option", { name: /BPRI-1-30/ }))
    await waitFor(() => expect(dataDoAjuste().value).toBe("2026-03-02"))
    fireEvent.change(dataDoAjuste(), { target: { value: "2026-03-15" } })
    expect(within(dialogo()).getByText("Até a véspera, as aulas da disciplina ficam na sala de antes.")).toBeTruthy()
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(acoes.ajustarSalaDaDisciplina).toHaveBeenCalledWith({ disciplinaTurmaId: 10, salaId: 7, aPartirDe: "2026-03-15", confirmarCapacidade: false })
  })

  it("a data antes da primeira possível volta recusada pelo serviço, no diálogo", async () => {
    const ajustar = vi.fn<AcoesDaTurma["ajustarSalaDaDisciplina"]>(async () => ({
      ok: false,
      motivo: "As datas passadas ficam como foram: a mudança vale a partir de 02/03/2026.",
      regra: "RN56",
    }))
    renderDetalhe(turmaDetalhada(), acoesFalsas({ ajustarSalaDaDisciplina: ajustar }))
    fireEvent.click(within(linhaDe("Biologia")).getByRole("button", { name: "Ajustar sala" }))
    fireEvent.click(within(dialogo()).getByRole("combobox", { name: "Sala" }))
    fireEvent.click(screen.getByRole("option", { name: /BPRI-1-30/ }))
    fireEvent.change(dataDoAjuste(), { target: { value: "2026-02-20" } })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    expect(await within(dialogo()).findByText(/a mudança vale a partir de 02\/03\/2026/)).toBeTruthy()
  })

  it("sem ajuste, voltar à sala de referência não pede a prévia: a data fica em branco e vale a primeira possível", () => {
    const acoes = acoesFalsas()
    renderDetalhe(turmaDetalhada(), acoes)
    fireEvent.click(within(linhaDe("Biologia")).getByRole("button", { name: "Ajustar sala" }))
    expect(acoes.previaDoAjuste).not.toHaveBeenCalled()
    expect(dataDoAjuste().value).toBe("")
    expect(within(dialogo()).getByText("Em branco, o ajuste vale a partir da primeira data possível.")).toBeTruthy()
  })

  it("quando o serviço pede confirmação de capacidade, pergunta e reenvia confirmado", async () => {
    const ajustar = vi
      .fn<AcoesDaTurma["ajustarSalaDaDisciplina"]>()
      .mockResolvedValueOnce({ ok: false, motivo: "São 35 alunos para 30 cadeiras na BPRI-1-30. Confirme para gravar acima da capacidade.", regra: "RN25" })
      .mockResolvedValueOnce(ok({ turma: turmaDetalhada(), semSala: [], tambemEm: null }))
    renderDetalhe(turmaDetalhada(), acoesFalsas({ ajustarSalaDaDisciplina: ajustar }))
    fireEvent.click(within(linhaDe("Biologia")).getByRole("button", { name: "Ajustar sala" }))
    fireEvent.click(within(dialogo()).getByRole("combobox", { name: "Sala" }))
    fireEvent.click(screen.getByRole("option", { name: /BPRI-1-30/ }))
    await waitFor(() => expect(dataDoAjuste().value).toBe("2026-08-03"))
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    expect(await within(dialogo()).findByText(/São 35 alunos para 30 cadeiras/)).toBeTruthy()
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Confirmar e salvar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(ajustar).toHaveBeenLastCalledWith({ disciplinaTurmaId: 10, salaId: 7, aPartirDe: "2026-08-03", confirmarCapacidade: true })
  })

  it("a recusa de capacidade que volta depois de trocar a sala não vale para a sala nova", async () => {
    let responder: (r: Awaited<ReturnType<AcoesDaTurma["ajustarSalaDaDisciplina"]>>) => void = () => {}
    const ajustar = vi.fn<AcoesDaTurma["ajustarSalaDaDisciplina"]>(() => new Promise((resolve) => (responder = resolve)))
    renderDetalhe(turmaDetalhada(), acoesFalsas({ ajustarSalaDaDisciplina: ajustar }))
    fireEvent.click(within(linhaDe("Biologia")).getByRole("button", { name: "Ajustar sala" }))
    fireEvent.click(within(dialogo()).getByRole("combobox", { name: "Sala" }))
    fireEvent.click(screen.getByRole("option", { name: /BPRI-1-30/ }))
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    // Antes de a resposta voltar, a pessoa troca para outra sala.
    fireEvent.click(within(dialogo()).getByRole("combobox", { name: "Sala" }))
    fireEvent.click(screen.getByRole("option", { name: /Sala de referência/ }))
    await act(async () => {
      responder({ ok: false, motivo: "São 35 alunos para 30 cadeiras na BPRI-1-30.", regra: "RN25" })
    })
    // A confirmação era da BPRI-1-30: para a sala de agora, a primeira tentativa segue a validação normal.
    expect(within(dialogo()).queryByRole("button", { name: "Confirmar e salvar" })).toBeNull()
    expect(within(dialogo()).queryByText(/35 alunos para 30 cadeiras/)).toBeNull()
    expect(within(dialogo()).getByRole("button", { name: "Salvar" })).toBeTruthy()
  })

  it("a sala do ajuste que foi desativada aparece como tal e exige escolher outra antes de salvar", () => {
    const t = turmaDetalhada()
    t.disciplinas[0].aulas[0].sala = { id: 99, codigo: "BPRI-9-99", origem: "ajuste_disciplina" }
    renderDetalhe(t, acoesFalsas())
    fireEvent.click(within(linhaDe("Biologia")).getByRole("button", { name: "Ajustar sala" }))
    expect(within(dialogo()).getByText(/BPRI-9-99 está desativada/)).toBeTruthy()
    expect(within(dialogo()).getByRole("button", { name: "Salvar" }).hasAttribute("disabled")).toBe(true)
    fireEvent.click(within(dialogo()).getByRole("combobox", { name: "Sala" }))
    fireEvent.click(screen.getByRole("option", { name: /Sala de referência/ }))
    expect(within(dialogo()).getByRole("button", { name: "Salvar" }).hasAttribute("disabled")).toBe(false)
  })

  it("volta a disciplina à sala da turma com salaId nulo", async () => {
    const acoes = acoesFalsas()
    renderDetalhe(turmaDetalhada(), acoes)
    fireEvent.click(within(linhaDe("Biologia")).getByRole("button", { name: "Ajustar sala" }))
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    await waitFor(() => expect(acoes.ajustarSalaDaDisciplina).toHaveBeenCalledWith({ disciplinaTurmaId: 10, salaId: null, confirmarCapacidade: false }))
  })

  it("altera nome, docentes e quantidade da disciplina", async () => {
    const acoes = acoesFalsas()
    renderDetalhe(turmaDetalhada(), acoes)
    fireEvent.click(within(linhaDe("Biologia")).getByRole("button", { name: "Alterar" }))
    expect((within(dialogo()).getByLabelText(/Docente/) as HTMLInputElement).value).toBe("Ana Lima")
    fireEvent.change(within(dialogo()).getByLabelText("Nome da disciplina"), { target: { value: "Biologia II" } })
    fireEvent.change(within(dialogo()).getByLabelText(/Quantidade de alunos/), { target: { value: "20" } })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(acoes.alterarDisciplina).toHaveBeenCalledWith({ id: 10, nome: "Biologia II", docentes: ["Ana Lima"], quantidadeAlunos: 20 })
  })

  it("recusa do serviço ao excluir disciplina aparece na tela", async () => {
    const acoes = acoesFalsas({
      excluirDisciplina: vi.fn(async () => ({ ok: false as const, motivo: "A disciplina não está mais na turma. Atualize a tela." })),
    })
    renderDetalhe(turmaDetalhada(), acoes)
    fireEvent.click(within(linhaDe("Física")).getByRole("button", { name: "Alterar" }))
    fireEvent.click(within(dialogo()).getByRole("button", { name: /Excluir disciplina/ }))
    // O primeiro clique avisa o que sai; só a confirmação apaga.
    expect(acoes.excluirDisciplina).not.toHaveBeenCalled()
    expect(within(dialogo()).getByText(/apaga a disciplina e (a aula|as \d+ aulas) dela/)).toBeTruthy()
    fireEvent.click(within(dialogo()).getByRole("button", { name: /Confirmar exclusão/ }))
    expect(await within(dialogo()).findByText("A disciplina não está mais na turma. Atualize a tela.")).toBeTruthy()
    expect(acoes.excluirDisciplina).toHaveBeenCalledWith(13)
  })

  describe("sábado", () => {
    it("a aula de sábado aparece numa lista própria e abre para alterar ou excluir", async () => {
      const t = turmaDetalhada()
      t.disciplinas[3].aulas.push(aulaDaTurma(120, 6, [1], { sala: { id: 1, codigo: "BPRI-1-24", origem: "sala_referencia" } }))
      const acoes = acoesFalsas()
      renderDetalhe(t, acoes)
      const card = screen.getByRole("heading", { name: "Aulas de sábado" }).closest("[data-slot=card]") as HTMLElement
      fireEvent.click(within(card).getByRole("button", { name: /Física/ }))
      expect(within(dialogo()).getByRole("heading", { name: "Aula de Física" })).toBeTruthy()
      fireEvent.click(within(dialogo()).getByRole("button", { name: /Excluir aula/ }))
      fireEvent.click(within(dialogo()).getByRole("button", { name: /Confirmar exclusão/ }))
      await waitFor(() => expect(acoes.excluirAula).toHaveBeenCalledWith(120))
    })
  })

  describe("contraturno", () => {
    /** A 211C da manhã com Física também na 2ª e 3ª aulas da tarde de quarta. */
    const comContraturno = () => {
      const t = turmaDetalhada()
      t.disciplinas[3].aulas.push(
        aulaDaTurma(104, 3, [], {
          sala: null,
          faixas: [2, 3].map((ordem) => ({ id: faixasDaTarde[ordem - 1].id, ordem, turno: "Tarde", inicio: faixasDaTarde[ordem - 1].inicio, fim: faixasDaTarde[ordem - 1].fim })),
        }),
      )
      return t
    }

    it("a aula da tarde não entra na grade da manhã e aparece em Aulas no contraturno", () => {
      renderDetalhe(comContraturno())
      expect(celula("Quarta-2").textContent).toContain("Aula vaga")
      const card = screen.getByRole("heading", { name: "Aulas no contraturno" }).closest("[data-slot=card]") as HTMLElement
      expect(within(card).getByText("Física")).toBeTruthy()
      expect(within(card).getByText(/Quarta, 13h50 · Tarde/)).toBeTruthy()
    })

    it("alterar a aula do contraturno manda as faixas da tarde", async () => {
      const acoes = acoesFalsas()
      renderDetalhe(comContraturno(), acoes)
      const card = screen.getByRole("heading", { name: "Aulas no contraturno" }).closest("[data-slot=card]") as HTMLElement
      fireEvent.click(within(card).getByRole("button", { name: /Física/ }))
      expect(within(dialogo()).getByRole("heading", { name: "Aula de Física" })).toBeTruthy()
      expect(within(dialogo()).getByRole("button", { name: /2ª · 13h50/ }).getAttribute("aria-pressed")).toBe("true")
      fireEvent.click(within(dialogo()).getByRole("button", { name: /4ª/ }))
      fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
      await waitFor(() =>
        expect(acoes.salvarAula).toHaveBeenCalledWith(expect.objectContaining({ aulaId: 104, disciplinaTurmaId: 13, diaSemana: 3, faixaIds: [52, 53, 54] })),
      )
    })

    it("aula nova no turno da tarde manda as faixas da tarde", async () => {
      const acoes = acoesFalsas()
      renderDetalhe(turmaDetalhada(), acoes)
      fireEvent.click(screen.getByRole("button", { name: "Incluir aula" }))
      fireEvent.change(within(dialogo()).getByLabelText("Disciplina"), { target: { value: "Biologia" } })
      fireEvent.click(within(dialogo()).getByRole("combobox", { name: "Turno" }))
      fireEvent.click(screen.getByRole("option", { name: /Tarde/ }))
      fireEvent.click(within(dialogo()).getByRole("button", { name: /1ª · 13h00/ }))
      fireEvent.click(within(dialogo()).getByRole("button", { name: "Incluir aula" }))
      await waitFor(() => expect(acoes.salvarAula).toHaveBeenCalledWith(expect.objectContaining({ disciplinaTurmaId: 10, diaSemana: 1, faixaIds: [51] })))
    })
  })

  describe("dados, exclusão e histórico da turma", () => {
    it("renames a class created by hand, changes the course and follows the new address", async () => {
      const acoes = acoesFalsas()
      renderDetalhe(turmaDetalhada({ origemCadastro: "manual" }), acoes)
      fireEvent.click(screen.getByRole("button", { name: "Alterar dados" }))
      fireEvent.change(within(dialogo()).getByLabelText("Nome da turma"), { target: { value: "211D Manhã" } })
      fireEvent.click(within(dialogo()).getByLabelText("Reoferta"))
      fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
      await waitFor(() =>
        expect(acoes.alterarTurma).toHaveBeenCalledWith({ id: 12, nome: "211D Manhã", cursoId: 1, reoferta: true }),
      )
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/alocacao/turmas/12-211d-manha"))
    })

    it("keeps the name of a class from the official timetable, which the next version finds it by", () => {
      renderDetalhe(turmaDetalhada())
      fireEvent.click(screen.getByRole("button", { name: "Alterar dados" }))
      expect((within(dialogo()).getByLabelText("Nome da turma") as HTMLInputElement).disabled).toBe(true)
      // Sem mudança, não há o que salvar.
      expect((within(dialogo()).getByRole("button", { name: "Salvar" }) as HTMLButtonElement).disabled).toBe(true)
    })

    it("shows the refusal and stays on the dialog", async () => {
      const acoes = acoesFalsas({ alterarTurma: vi.fn(async () => ({ ok: false as const, motivo: "O curso Edificações está desativado." })) })
      renderDetalhe(turmaDetalhada({ origemCadastro: "manual" }), acoes)
      fireEvent.click(screen.getByRole("button", { name: "Alterar dados" }))
      fireEvent.click(within(dialogo()).getByLabelText("Reoferta"))
      fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
      expect(await within(dialogo()).findByRole("alert")).toHaveProperty("textContent", "O curso Edificações está desativado.")
      expect(replace).not.toHaveBeenCalled()
    })

    it("deletes a class created by hand after confirming, and goes back to the list", async () => {
      const acoes = acoesFalsas()
      renderDetalhe(turmaDetalhada({ origemCadastro: "manual" }), acoes)
      fireEvent.pointerDown(screen.getByRole("button", { name: "Mais ações" }), { button: 0, ctrlKey: false })
      fireEvent.click(await screen.findByRole("menuitem", { name: "Excluir turma" }))
      expect(within(dialogo()).getByText(/Não tem volta/)).toBeTruthy()
      expect(acoes.excluirTurma).not.toHaveBeenCalled()
      fireEvent.click(within(dialogo()).getByRole("button", { name: "Excluir turma" }))
      await waitFor(() => expect(acoes.excluirTurma).toHaveBeenCalledWith(12))
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/alocacao/turmas"))
    })

    it("does not delete a class from the official timetable, and says why", async () => {
      renderDetalhe(turmaDetalhada())
      fireEvent.pointerDown(screen.getByRole("button", { name: "Mais ações" }), { button: 0, ctrlKey: false })
      const item = await screen.findByRole("menuitem", { name: /Excluir turma/ })
      expect(item.getAttribute("aria-disabled")).toBe("true")
      expect(item.textContent).toContain("veio do horário oficial")
    })

    it("lists the history of the class with course names instead of ids", async () => {
      const acoes = acoesFalsas({
        historicoDaTurma: vi.fn(async () =>
          ok({
            itens: [
              {
                id: 1,
                em: "2026-03-02T13:00:00-03:00",
                usuario: { id: 5, nome: "Paulo Lima" },
                acao: "alteracao" as const,
                entidade: "turma",
                rotulo: "Turma",
                registroId: "12",
                identificacao: "211C Manhã",
                campos: [
                  { campo: "curso_id", antes: 1, depois: 2, rotulo: "Curso", antesTexto: "DS", depoisTexto: "EDI" },
                  { campo: "reoferta", antes: false, depois: true, rotulo: "Reoferta", antesTexto: "não", depoisTexto: "sim" },
                ],
                detalhe: null,
              },
            ],
            total: 1,
            pagina: 1,
            porPagina: 50,
          }),
        ),
      })
      renderDetalhe(turmaDetalhada(), acoes)
      fireEvent.click(screen.getByRole("button", { name: "Histórico" }))
      expect(await within(dialogo()).findByText("Curso: DS → EDI")).toBeTruthy()
      expect(within(dialogo()).getByText("Reoferta: não → sim")).toBeTruthy()
      expect(within(dialogo()).getByText(/Paulo Lima/)).toBeTruthy()
      expect(acoes.historicoDaTurma).toHaveBeenCalledWith(12)
    })
  })
})
