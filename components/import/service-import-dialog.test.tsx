import type { importacao } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ServiceImportDialog } from "./service-import-dialog"

afterEach(cleanup)

const previa: importacao.PreviaDaImportacao = {
  cadastro: "cursos",
  titulo: "Cursos",
  assinatura: "a".repeat(64),
  colunas: [
    { chave: "sigla", titulo: "Sigla" },
    { chave: "nome", titulo: "Nome" },
  ],
  linhas: [
    { linha: 2, valores: { sigla: "DS", nome: "Desenvolvimento de Sistemas" }, acao: "inclui", nota: null, problema: null },
    { linha: 3, valores: { sigla: "MEC", nome: "Mecânica" }, acao: "atualiza", nota: "nome: Mec → Mecânica", problema: null },
    { linha: 4, valores: { sigla: "X", nome: "" }, acao: null, nota: null, problema: "A sigla deve ter de 2 a 8 letras ou números." },
    { linha: 5, valores: { sigla: "ELE", nome: "Eletrotécnica" }, acao: "sem_mudanca", nota: null, problema: null },
  ],
  totais: { inclui: 1, atualiza: 1, sem_mudanca: 1, com_problema: 1 },
}

function desenhar(props: Partial<React.ComponentProps<typeof ServiceImportDialog>> = {}) {
  const acoes = {
    previa: vi.fn<(dados: FormData) => Promise<unknown>>(async () => ({ ok: true as const, dados: previa })),
    importar: vi.fn<(dados: FormData) => Promise<unknown>>(async () => ({ ok: true as const, dados: { totais: { inclui: 1, atualiza: 1, sem_mudanca: 0 }, recusadas: [], senhas: [] } })),
  }
  const onFechar = vi.fn()
  render(<ServiceImportDialog cadastro="cursos" acoes={acoes as never} onFechar={onFechar} {...props} />)
  return { acoes, onFechar }
}

const enviar = (nome = "cursos.xlsx") => {
  fireEvent.change(screen.getByLabelText("Planilha"), { target: { files: [new File(["x"], nome)] } })
  fireEvent.click(screen.getByRole("button", { name: "Validar planilha" }))
}

describe("ServiceImportDialog", () => {
  it("oferece a planilha modelo do cadastro, pelo serviço", () => {
    desenhar({ semestreId: 2, cadastro: "dias-sem-aula" })
    expect(screen.getByRole("heading", { name: "Importar dias sem aula" })).toBeTruthy()
    expect(screen.getByRole("link", { name: "Baixar planilha modelo" }).getAttribute("href")).toBe("/api/planilhas-modelo/dias-sem-aula?semestre=2")
  })

  it("valida a planilha no serviço e mostra o que cada linha faz, com os totais", async () => {
    const { acoes } = desenhar()
    enviar()
    await screen.findByText("Desenvolvimento de Sistemas")
    const dados = acoes.previa.mock.calls[0][0]
    expect(dados.get("cadastro")).toBe("cursos")
    expect((dados.get("arquivo") as File).name).toBe("cursos.xlsx")
    expect(screen.getByText("1 será incluída · 1 atualiza · 1 sem mudança · 1 com problema")).toBeTruthy()
    const linha3 = screen.getByText("Mecânica").closest("tr") as HTMLElement
    expect(within(linha3).getByText("Atualiza")).toBeTruthy()
    expect(within(linha3).getByText("nome: Mec → Mecânica")).toBeTruthy()
    expect(screen.getByText("A sigla deve ter de 2 a 8 letras ou números.")).toBeTruthy()
  })

  it("grava só as linhas que incluem ou atualizam, com a assinatura da prévia, e mostra o resultado", async () => {
    const { acoes } = desenhar()
    enviar()
    fireEvent.click(await screen.findByRole("button", { name: "Gravar 2 linhas" }))
    await screen.findByText("1 incluída · 1 atualizada.")
    const dados = acoes.importar.mock.calls[0][0]
    expect(dados.get("assinatura")).toBe("a".repeat(64))
    expect(dados.getAll("linha")).toEqual(["2", "3"])
    expect((dados.get("arquivo") as File).name).toBe("cursos.xlsx")
  })

  it("a recusa da validação aparece, e dá para mandar outra planilha", async () => {
    const { acoes } = desenhar()
    acoes.previa.mockResolvedValueOnce({ ok: false, motivo: "A planilha não tem a coluna Sigla." } as never)
    enviar()
    expect(await screen.findByText("A planilha não tem a coluna Sigla.")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Validar planilha" })).toBeTruthy()
  })

  it("as linhas recusadas na gravação ficam listadas", async () => {
    const { acoes } = desenhar()
    acoes.importar.mockResolvedValueOnce({ ok: true, dados: { totais: { inclui: 1, atualiza: 0, sem_mudanca: 0 }, recusadas: [{ linha: 3, problema: "O curso foi desativado." }], senhas: [] } } as never)
    enviar()
    fireEvent.click(await screen.findByRole("button", { name: "Gravar 2 linhas" }))
    expect(await screen.findByText("Linha 3: O curso foi desativado.")).toBeTruthy()
  })
})
