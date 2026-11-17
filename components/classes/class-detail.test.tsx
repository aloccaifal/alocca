import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { ClassDetail } from "./class-detail"
import { definirSala, resetarTurmas } from "./store"
import { turmas } from "./classes-data"

afterEach(() => {
  cleanup()
  resetarTurmas()
})

const porId = (id: string) => {
  const turma = turmas.find((t) => t.id === id)
  if (!turma) throw new Error(`turma ${id} não existe no fixture`)
  return turma
}

const renderDetalhe = (id = "912c-manha") =>
  render(<ClassDetail turma={porId(id)} />)

const celulasGrade = () =>
  [...document.querySelectorAll("[data-aula]")].map((el) =>
    el.textContent?.trim(),
  )

/** Uma faixa da grade, pelo nome que a loja usa: "Quinta-6". */
const celula = (chave: string) => {
  const el = document.querySelector(`[data-aula="${chave}"]`)
  if (!el) throw new Error(`faixa ${chave} não está na grade`)
  return el as HTMLElement
}

const dialogo = () => screen.getByRole("dialog")

const cardDisciplinas = () =>
  screen
    .getByRole("heading", { name: "Disciplinas e salas" })
    .closest("[data-slot=card]") as HTMLElement

/** A linha da disciplina na tabela de disciplinas e salas. */
const linhaDe = (disciplina: string) =>
  within(cardDisciplinas()).getByText(disciplina).closest("tr") as HTMLElement

/** Botão desativado que ainda recebe foco: é assim que o motivo fica acessível. */
const acaoDesativada = (nome: string) => {
  const botao = screen.getByRole("button", { name: nome })
  expect(botao.getAttribute("aria-disabled")).toBe("true")
  expect(botao.hasAttribute("disabled")).toBe(false)
  return botao
}

describe("DetalheTurma", () => {
  it("titles the class the way the prototype writes it", () => {
    renderDetalhe()
    expect(
      screen.getByRole("heading", { level: 1, name: /912C · Desenvolvimento de Sistemas/ }),
    ).toBeTruthy()
    expect(screen.getByText(/Manhã · Técnico · ano letivo 2026.1\/2026.2/)).toBeTruthy()
  })

  it("shows the reference room, its chairs and the situation", () => {
    renderDetalhe()
    // A sala aparece no card de dados, na grade e nas disciplinas.
    expect(screen.getAllByText("BPRI-1-24").length).toBeGreaterThan(1)
    expect(screen.getByText("40 cadeiras")).toBeTruthy()
    expect(screen.getByText("Alocada")).toBeTruthy()
  })

  it("shows the class without a room as sem sala, not blank", () => {
    renderDetalhe("911c-manha")
    expect(screen.getByText("Sem sala")).toBeTruthy()
    expect(screen.getAllByText("sem sala").length).toBeGreaterThan(0)
  })

  it("draws the 30 slots of the week with one free slot", () => {
    renderDetalhe()
    const celulas = celulasGrade()
    expect(celulas).toHaveLength(30)
    expect(celulas.filter((c) => c?.includes("Aula vaga"))).toHaveLength(1)
  })

  it("puts the first class of the week in the reference room", () => {
    renderDetalhe()
    expect(celulasGrade()[0]).toBe("BiologiaBPRI-1-24")
  })

  it("reports how many classes the week has", () => {
    renderDetalhe()
    const campo = screen.getByText("Aulas na semana").parentElement
    expect(campo?.textContent).toBe("Aulas na semana29")
  })

  it("lists the class pendências as aulas sem sala", () => {
    renderDetalhe()
    expect(screen.getByText("Física")).toBeTruthy()
    expect(screen.getByText("quarta-feira, 2ª aula da manhã")).toBeTruthy()
  })

  it("says so when the class has no class without a room", () => {
    renderDetalhe("721c-tarde")
    expect(screen.getByText("Nenhuma aula sem sala nesta turma.")).toBeTruthy()
  })

  it("offers Ajustar sala only where the class uses the reference room", () => {
    renderDetalhe()
    // Oito disciplinas, seis delas na sala da turma.
    expect(screen.getAllByRole("button", { name: "Ajustar sala" })).toHaveLength(6)

    const card = screen
      .getByRole("heading", { name: "Disciplinas e salas" })
      .closest("[data-slot=card]") as HTMLElement
    const linha = within(card)
      .getByText("Programação Web")
      .closest("tr") as HTMLElement
    expect(within(linha).queryByRole("button", { name: "Ajustar sala" })).toBeNull()
    expect(within(linha).getByText("Horário oficial")).toBeTruthy()
  })

  it("links Voltar back to the list", () => {
    renderDetalhe()
    expect(screen.getByRole("link", { name: /Voltar/ }).getAttribute("href")).toBe(
      "/alocacao/turmas",
    )
  })

  /*
    O tooltip em si não se abre no jsdom: o Radix abre no timer do
    delayDuration e o ambiente não dispara o ciclo inteiro — no navegador ele
    abre no foco, que é o que importa. O que dá para provar aqui é que o botão
    continua no fluxo de tabulação, porque é isso que torna o motivo legível.
  */
  it("sends the room action to the allocation screen", () => {
    renderDetalhe()
    // Trocar sala deixou de ser botão mudo: tem destino, e o destino é a tela
    // que escolhe a sala.
    const trocar = screen.getByRole("link", { name: "Trocar sala" })
    expect(trocar.getAttribute("href")).toBe("/alocacao/turmas/912c-manha/alocar")
  })

  it("calls the action alocar when the class has no room", () => {
    renderDetalhe("911c-manha")
    const alocar = screen.getByRole("link", { name: "Alocar sala" })
    expect(alocar.getAttribute("href")).toBe("/alocacao/turmas/911c-manha/alocar")
  })

  it("tells what the last action did", () => {
    renderDetalhe()
    // A troca acontece fora do componente — é a loja que avisa, e a tela relê.
    act(() => definirSala("912c-manha", "BINF-T-02", "20/04/2026"))
    expect(
      screen.getByRole("status").textContent,
    ).toContain("912C na BINF-T-02 a partir de 20/04/2026")
    // E a sala nova é a que aparece no card de dados.
    expect(screen.getAllByText("BINF-T-02").length).toBeGreaterThan(0)
    resetarTurmas()
  })

  /*
    O que ainda não tem serviço atrás continua botao focável com o motivo no
    tooltip. O que tem dado na loja — estimativa, sala de disciplina, disciplina e
    encaixe — deixou de ser botão mudo.
  */
  it("keeps every action of the cards reachable", () => {
    renderDetalhe()
    acaoDesativada("Histórico")
    acaoDesativada("Alterar dados")

    for (const nome of ["Editar", "Ajustar sala", "Alterar"])
      expect(
        screen.getAllByRole("button", { name: nome }).every((b) => !b.hasAttribute("disabled")),
      ).toBe(true)
  })

  it("sends a class without a room to the screen that gives it one", () => {
    renderDetalhe()
    const encaixar = screen.getAllByRole("link", { name: "Encaixar" })[0]
    expect(encaixar.getAttribute("href")).toContain("/alocacao/encaixes?aula=")
  })

  /*
    A grade não é um cartaz para olhar: cada faixa é um botão, e é por ela que a
    aula entra, muda e sai — como no protótipo navegável.
  */
  it("makes every slot of the week a button", () => {
    renderDetalhe()
    expect(document.querySelectorAll("button[data-aula]")).toHaveLength(30)
  })

  it("opens the dialog of the class clicked in the grid", () => {
    renderDetalhe()
    fireEvent.click(celula("Segunda-1"))
    expect(within(dialogo()).getByRole("heading").textContent).toContain("Aula de Biologia")
    expect(
      within(dialogo()).getByRole("button", { name: "Excluir aula" }),
    ).toBeTruthy()
    // A aula que se edita não se muda de faixa: ela já tem a sua.
    expect(within(dialogo()).getByRole("button", { name: /1ª · 7h00/ }).hasAttribute("disabled")).toBe(true)
  })

  it("opens an empty dialog from Incluir aula", () => {
    renderDetalhe()
    fireEvent.click(screen.getByRole("button", { name: "Incluir aula" }))
    expect(within(dialogo()).getByRole("heading").textContent).toContain("Incluir aula na 912C")
    expect(within(dialogo()).queryByRole("button", { name: "Excluir aula" })).toBeNull()
  })

  it("writes the class typed into the slot it was given", () => {
    renderDetalhe()
    // Quinta 6ª é a única faixa vaga da semana.
    fireEvent.click(celula("Quinta-6"))
    fireEvent.change(within(dialogo()).getByLabelText("Disciplina"), {
      target: { value: "Física" },
    })
    fireEvent.click(
      within(dialogo()).getByRole("button", { name: "Incluir aula" }),
    )
    expect(celula("Quinta-6").textContent).toContain("Física")
    // E a tela diz o que aconteceu.
    expect(screen.getByRole("status").textContent).toContain("Física")
  })

  it("excludes the class and leaves the slot vaga", () => {
    renderDetalhe()
    fireEvent.click(celula("Segunda-1"))
    fireEvent.click(
      within(dialogo()).getByRole("button", { name: "Excluir aula" }),
    )
    expect(celula("Segunda-1").textContent).toContain("Aula vaga")
  })

  it("says why a slot cannot take the class before saving", () => {
    renderDetalhe()
    fireEvent.click(celula("Quinta-6"))
    fireEvent.change(within(dialogo()).getByLabelText("Disciplina"), {
      target: { value: "Física" },
    })
    // Quinta 1ª já é Biologia: a turma não ocupa o mesmo horário duas vezes.
    fireEvent.click(
      within(dialogo()).getByRole("button", { name: /1ª · 7h00/ }),
    )
    expect(within(dialogo()).getByText(/já tem Biologia/)).toBeTruthy()
    expect(
      within(dialogo()).getByRole("button", { name: "Incluir aula" }).hasAttribute("disabled"),
    ).toBe(true)
  })

  /*
    O que já tem dado na loja tem de poder ser escrito: estimativa, sala de uma
    disciplina e a própria disciplina. Cada um abre um diálogo, grava e diz o que
    mudou — não um botão mudo.
  */
  it("writes the estimate the person typed", () => {
    renderDetalhe()
    fireEvent.click(screen.getByRole("button", { name: "Editar" }))
    fireEvent.change(within(dialogo()).getByLabelText("Estimativa de alunos"), {
      target: { value: "28" },
    })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))
    expect(screen.getAllByText(/28 alunos/).length).toBeGreaterThan(0)
    expect(screen.getByRole("status").textContent).toContain("28")
  })

  it("moves only the subject whose room was adjusted", () => {
    renderDetalhe()
    const linha = linhaDe("Biologia")
    fireEvent.click(within(linha).getByRole("button", { name: "Ajustar sala" }))
    fireEvent.click(within(dialogo()).getByRole("combobox", { name: "Sala" }))
    /*
      O conteúdo do Select vive em portal próprio, fora do diálogo — é por isso
      que a opção se procura no documento, como na tela de alocação.
    */
    fireEvent.click(screen.getByRole("option", { name: /BPRI-1-04/ }))
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))

    expect(within(linhaDe("Biologia")).getByText("BPRI-1-04")).toBeTruthy()
    // As outras disciplinas ficaram na sala de referência.
    expect(within(linhaDe("História")).getByText("BPRI-1-24")).toBeTruthy()
  })

  it("renames the subject everywhere it appears", () => {
    renderDetalhe()
    fireEvent.click(within(linhaDe("Biologia")).getByRole("button", { name: "Alterar" }))
    fireEvent.change(within(dialogo()).getByLabelText("Nome da disciplina"), {
      target: { value: "Biologia Aplicada" },
    })
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Salvar" }))

    expect(linhaDe("Biologia Aplicada")).toBeTruthy()
    // A grade também passou a escrever o nome novo.
    expect(celula("Segunda-1").textContent).toContain("Biologia Aplicada")
  })

  it("refuses a name the class already has", () => {
    renderDetalhe()
    fireEvent.click(within(linhaDe("Biologia")).getByRole("button", { name: "Alterar" }))
    fireEvent.change(within(dialogo()).getByLabelText("Nome da disciplina"), {
      target: { value: "História" },
    })
    expect(within(dialogo()).getByText(/já tem a disciplina/)).toBeTruthy()
    expect(
      within(dialogo()).getByRole("button", { name: "Salvar" }).hasAttribute("disabled"),
    ).toBe(true)
  })

  it("takes the subject out of the week when it is excluded", () => {
    renderDetalhe()
    fireEvent.click(within(linhaDe("Biologia")).getByRole("button", { name: "Alterar" }))
    fireEvent.click(within(dialogo()).getByRole("button", { name: "Excluir disciplina" }))

    expect(within(cardDisciplinas()).queryByText("Biologia")).toBeNull()
    expect(celula("Segunda-1").textContent).toContain("Aula vaga")
  })

  it("says the estimate is missing instead of showing zero", () => {
    renderDetalhe("1p-gestao-turismo-noite")
    expect(screen.getByText("sem estimativa")).toBeTruthy()
    expect(screen.getByText("ainda não definida")).toBeTruthy()
  })

  it("names where the class comes from without inventing a class", () => {
    renderDetalhe("912c-manha")
    expect(screen.getByText(/30 aprovados \+ 5 repetentes/)).toBeTruthy()
  })

  it("tells an intake class from one that continues", () => {
    renderDetalhe("911c-manha")
    expect(screen.getByText("turma nova neste semestre")).toBeTruthy()
    cleanup()
    renderDetalhe("913c-manha")
    expect(screen.getByText("continua de semestre anterior")).toBeTruthy()
  })
})
