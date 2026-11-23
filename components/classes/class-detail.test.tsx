import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { ClassDetail } from "./class-detail"
import { aulaDaTurma, faixasDaManha, turmaDetalhada } from "./fixture-turmas"

afterEach(cleanup)

const renderDetalhe = (turma = turmaDetalhada()) => render(<ClassDetail turma={turma} faixas={faixasDaManha} />)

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

/** Botão desativado que ainda recebe foco: é assim que o motivo fica acessível. */
const acaoDesativada = (botao: HTMLElement) => {
  expect(botao.getAttribute("aria-disabled")).toBe("true")
  expect(botao.hasAttribute("disabled")).toBe(false)
}

describe("DetalheTurma", () => {
  it("mostra a grade e a sala vindas do banco", () => {
    render(
      <ClassDetail turma={turmaDetalhada({ salaReferencia: { id: 1, codigo: "BPRI-1-24", capacidade: 40 } })} faixas={faixasDaManha} />,
    )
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

  /*
    Sem as ações (que chegam na próxima entrega), o que grava continua focável, com o
    motivo no tooltip, mas não abre nada.
  */
  it("deixa desativado o que grava enquanto as ações não chegam", () => {
    renderDetalhe()
    acaoDesativada(screen.getByRole("button", { name: "Histórico" }))
    acaoDesativada(screen.getByRole("button", { name: "Alterar dados" }))
    acaoDesativada(screen.getByRole("button", { name: "Editar" }))
    acaoDesativada(screen.getByRole("button", { name: "Incluir aula" }))
    for (const botao of screen.getAllByRole("button", { name: "Ajustar sala" })) acaoDesativada(botao)
    for (const botao of screen.getAllByRole("button", { name: "Alterar" })) acaoDesativada(botao)
    for (const botao of document.querySelectorAll<HTMLElement>("button[data-aula]")) acaoDesativada(botao)
    expect(screen.getByRole("note").textContent).toMatch(/próxima entrega/)
  })

  it("não abre diálogo ao clicar numa faixa sem as ações", () => {
    renderDetalhe()
    celula("Segunda-1").click()
    expect(screen.queryByRole("dialog")).toBeNull()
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
