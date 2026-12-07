import type { importacao } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { InspectionImportButton } from "./inspection-import-button"

afterEach(cleanup)

const colunas = [
  { chave: "sala", titulo: "Sala" },
  { chave: "item", titulo: "Item" },
  { chave: "totalPresente", titulo: "Total presente" },
  { chave: "comProblema", titulo: "Com problema" },
  { chave: "naoVerificado", titulo: "Não verificado" },
  { chave: "problema", titulo: "Problema encontrado" },
]
const valores = (sala: string, item: string, total: string, comProblema = "", naoVerificado = "", problema = "") => ({
  sala,
  item,
  totalPresente: total,
  comProblema,
  naoVerificado,
  problema,
})

const previa: importacao.PreviaDaImportacao = {
  cadastro: "vistorias",
  titulo: "Vistorias",
  assinatura: "b".repeat(64),
  colunas,
  linhas: [
    { linha: 2, valores: valores("BPRI-1-04", "Cadeiras", "40", "2"), acao: "inclui", nota: "vistoria concluída: capacidade 40 → 38", problema: null },
    { linha: 3, valores: valores("BPRI-1-04", "Projetor", "1"), acao: "inclui", nota: null, problema: null },
    { linha: 4, valores: valores("BPRI-9-99", "Cadeiras", "30"), acao: null, nota: null, problema: "Sala BPRI-9-99 não cadastrada" },
    {
      linha: 5,
      valores: valores("BPRI-1-11", "Cadeiras", "40"),
      acao: null,
      nota: null,
      problema: "A vistoria da BPRI-1-11 não entra: outra linha dela tem problema (linha 6)",
    },
    { linha: 6, valores: valores("BPRI-1-11", "Lousa digital", "1"), acao: null, nota: null, problema: "Item Lousa digital fora do catálogo de vistoria" },
    { linha: 7, valores: valores("BPRI-1-17", "Cadeiras", "40"), acao: "sem_mudanca", nota: null, problema: null },
  ],
  totais: { inclui: 2, atualiza: 0, sem_mudanca: 1, com_problema: 3 },
}

function abrir() {
  const acoes = {
    previa: vi.fn<(dados: FormData) => Promise<unknown>>(async () => ({ ok: true as const, dados: previa })),
    importar: vi.fn<(dados: FormData) => Promise<unknown>>(async () => ({
      ok: true as const,
      dados: { totais: { inclui: 2, atualiza: 0, sem_mudanca: 0 }, recusadas: [], senhas: [] },
    })),
  }
  render(<InspectionImportButton semestreId={2} acoes={acoes as never} />)
  fireEvent.click(screen.getByRole("button", { name: "Importar vistorias" }))
  return acoes
}

describe("InspectionImportButton", () => {
  it("abre a importação com a planilha modelo das vistorias do semestre da tela (RF088, RF092)", () => {
    abrir()
    const dialogo = screen.getByRole("dialog")
    expect(within(dialogo).getByRole("heading", { name: "Importar vistorias" })).toBeTruthy()
    expect(within(dialogo).getByRole("link", { name: "Baixar planilha modelo" }).getAttribute("href")).toBe(
      "/api/planilhas-modelo/vistorias?semestre=2",
    )
  })

  it("mostra o motivo de cada linha com problema e grava só as confirmadas, no semestre da tela (RF089, RN43)", async () => {
    const acoes = abrir()
    fireEvent.change(screen.getByLabelText("Planilha"), { target: { files: [new File(["x"], "vistorias.xlsx")] } })
    fireEvent.click(screen.getByRole("button", { name: "Validar planilha" }))
    expect(await screen.findByText("Sala BPRI-9-99 não cadastrada")).toBeTruthy()
    expect(acoes.previa.mock.calls[0][0].get("cadastro")).toBe("vistorias")
    expect(acoes.previa.mock.calls[0][0].get("semestreId")).toBe("2")
    expect(screen.getByText("Item Lousa digital fora do catálogo de vistoria")).toBeTruthy()
    expect(screen.getByText("A vistoria da BPRI-1-11 não entra: outra linha dela tem problema (linha 6)")).toBeTruthy()
    expect(screen.getByText("vistoria concluída: capacidade 40 → 38")).toBeTruthy()
    expect(screen.getByText("2 serão incluídas · 0 atualizam · 1 sem mudança · 3 com problema")).toBeTruthy()

    // Nada é gravado antes da confirmação.
    expect(acoes.importar).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Gravar 2 linhas" }))
    await screen.findByText("2 incluídas · 0 atualizadas.")
    const dados = acoes.importar.mock.calls[0][0]
    expect(dados.get("cadastro")).toBe("vistorias")
    expect(dados.get("semestreId")).toBe("2")
    expect(dados.get("assinatura")).toBe("b".repeat(64))
    expect(dados.getAll("linha")).toEqual(["2", "3"])
  })
})
