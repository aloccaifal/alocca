import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { cadastros } from "@aloca/contracts"
import { afterEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

import type { AcoesDeSalas } from "./acoes-de-salas"
import { RegistryPanel } from "./registry-panel"

afterEach(cleanup)

const gerais = {
  cursos: {
    itens: [{ id: 3, sigla: "DS", nome: "Desenvolvimento de Sistemas", nivel: "tecnico_integrado" as const, ativo: true, blocoReferencia: { id: 1, sigla: "BXYZ", nome: "Bloco XYZ" } }],
    turmasPorCurso: { 3: 2 },
  },
  faixas: [],
  disciplinasFora: [{ id: 4, nome: "Educação Física" }],
  itensVistoria: [{ id: 5, nome: "Projetor", noFormulario: true, ordem: 1 }],
}

const acoesGerais = () => ({
  cursos: { incluir: vi.fn(), alterar: vi.fn(), desativar: vi.fn(), reativar: vi.fn() },
  faixas: { salvarFaixasPadrao: vi.fn() },
  fora: { incluir: vi.fn(), remover: vi.fn() },
  catalogo: { incluir: vi.fn(), renomear: vi.fn(), tirar: vi.fn(), devolver: vi.fn() },
  importacao: { previa: vi.fn(), importar: vi.fn() },
})

const bloco: cadastros.BlocoDaLista = { id: 1, sigla: "BXYZ", nome: "Bloco XYZ", salas: 2 }
const sala = (id: number, codigo: string): cadastros.SalaDaLista => ({
  id,
  codigo,
  bloco: { id: 1, sigla: "BXYZ", nome: "Bloco XYZ" },
  andar: 1,
  tipo: "convencional",
  nomeNoHorario: null,
  situacao: "ativa",
  indisponibilidade: null,
  capacidade: 30,
  defeitos: [],
  ultimaVistoria: null,
})

const acoesFalsas = (): AcoesDeSalas =>
  ({
    incluirSala: vi.fn(),
    alterarSala: vi.fn(),
    desativarSala: vi.fn(),
    reativarSala: vi.fn(),
    incluirBloco: vi.fn(),
    renomearBloco: vi.fn(),
    excluirBloco: vi.fn(async () => ({ ok: false as const, motivo: "Desative as salas do bloco antes." })),
  }) as unknown as AcoesDeSalas

const renderPainel = (props: Partial<Parameters<typeof RegistryPanel>[0]> = {}) =>
  render(
    <TooltipProvider>
      <RegistryPanel
        salas={[sala(1, "BXYZ-1-01"), sala(2, "BXYZ-1-02")]}
        blocos={[bloco]}
        acoes={acoesFalsas()}
        gerais={gerais}
        acoesGerais={acoesGerais() as never}
        {...props}
      />
    </TooltipProvider>,
  )

/*
 * Radix ativa a aba no mouseDown; um click sozinho não troca.
 */
const aba = (nome: string) => {
  const gatilho = screen.getByRole("tab", { name: nome })
  fireEvent.mouseDown(gatilho, { button: 0 })
  fireEvent.click(gatilho)
  return gatilho
}

/*
 * As ações da linha ficam atrás do "⋯"; o menu abre no pointerDown, como a aba.
 */
const abrirAcoes = (gatilho: HTMLElement) => {
  fireEvent.pointerDown(gatilho, { button: 0, ctrlKey: false })
  fireEvent.click(gatilho)
  return gatilho
}
const codigosNaTabela = () =>
  [...document.querySelectorAll("tbody tr")].map((tr) => tr.querySelector("td")?.textContent ?? "")

describe("RegistryPanel", () => {
  it("opens on the rooms tab with the rooms read from the database", () => {
    renderPainel()
    expect(aba("Salas").getAttribute("aria-selected")).toBe("true")
    expect(codigosNaTabela()).toEqual(["BXYZ-1-01", "BXYZ-1-02"])
    expect(document.body.textContent).toContain("2 salas")
  })

  it("starts on the tab the address asked for", () => {
    renderPainel({ abaInicial: "cursos" })
    aba("Cursos")
    expect(document.body.textContent).toContain("Desenvolvimento de Sistemas")
  })

  it("shows why the rooms did not load instead of an empty table", () => {
    renderPainel({ salas: [], blocos: [], erroDeLeitura: "Você não tem permissão." })
    expect(document.body.textContent).toContain("Você não tem permissão.")
    expect(document.body.textContent).not.toContain("Nenhuma sala cadastrada")
  })

  it("keeps a block that still has rooms and names the reason the service gave", async () => {
    const acoes = acoesFalsas()
    renderPainel({ acoes })
    aba("Blocos")
    abrirAcoes(screen.getAllByRole("button", { name: /^Ações do bloco/ })[0])
    fireEvent.click(screen.getByRole("menuitem", { name: "Excluir bloco" }))
    // Apaga do banco: o primeiro passo só pergunta.
    expect(acoes.excluirBloco).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("Isso apaga o bloco BXYZ")
    fireEvent.click(screen.getByRole("button", { name: "Confirmar exclusão" }))

    await waitFor(() => expect(document.body.textContent).toContain("O bloco não pode ser excluído"))
    expect(document.body.textContent).toContain("Desative as salas")
    expect(acoes.excluirBloco).toHaveBeenCalledWith(1)
  })

  it("a importação de blocos e salas abre a importação do serviço", () => {
    renderPainel()
    fireEvent.click(screen.getByRole("button", { name: /Importar blocos e salas/ }))
    expect(screen.getByRole("heading", { name: "Importar blocos e salas" })).toBeTruthy()
    expect(screen.getByRole("link", { name: "Baixar planilha modelo" }).getAttribute("href")).toBe("/api/planilhas-modelo/salas")
  })

  it("o bloco mostra os cursos que o têm como referência, do banco", () => {
    renderPainel()
    aba("Blocos")
    expect(screen.getByRole("row", { name: /BXYZ/ }).textContent).toContain("Desenvolvimento de Sistemas")
  })

  it("counts the active rooms a block holds", () => {
    renderPainel()
    aba("Blocos")
    const linha = screen.getByRole("row", { name: /BXYZ/ })
    expect(linha.textContent).toContain("2")
    expect(linha.textContent).toContain("60")
  })

  it("as outras abas mostram o que a página leu do banco, e a importação de cada uma vai ao serviço", () => {
    renderPainel()
    aba("Cursos")
    expect(screen.getByText("Desenvolvimento de Sistemas")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Importar cursos" }))
    expect(screen.getByRole("link", { name: "Baixar planilha modelo" }).getAttribute("href")).toBe("/api/planilhas-modelo/cursos")
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    aba("Disciplinas fora da sala")
    expect(screen.getByText("Educação Física")).toBeTruthy()
    aba("Catálogo de vistoria")
    expect(screen.getByText("Projetor")).toBeTruthy()
  })

  it("uma aba sem permissão diz isso no lugar da lista", () => {
    renderPainel({ gerais: { ...gerais, itensVistoria: null } })
    aba("Catálogo de vistoria")
    expect(screen.getByText("Sem permissão para consultar esta parte dos cadastros.")).toBeTruthy()
  })
})
