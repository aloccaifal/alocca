import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { resetarTurmas, turmasAtuais } from "../classes/store"
import { resetarCadastro } from "../registry/registry-store"

import { ImportarPdfButton } from "./importar-pdf-dialog"
import { resetarHorarioOficial, ultimaVersao } from "./schedule-store"

const celula = {
  dia: "Segunda",
  faixas: [{ ordem: 1, turno: "Manhã" as const, inicio: "07:00", fim: "07:50" }],
  disciplina: "MATEMÁTICA",
  docentes: ["INGRID SAMPAIO"],
  laboratorio: null,
  linhasOriginais: ["MATEMÁTICA", "INGRID SAMPAIO"],
  revisar: false,
  bbox: [0, 0, 10, 10] as [number, number, number, number],
}

const extracao = {
  totalPaginas: 2,
  paginas: [
    { pagina: 1, titulo: "CURSO DE QUÍMICA", blocos: [], pendencias: [] },
    { pagina: 2, titulo: "QUÍMICA - 711C", blocos: [celula], pendencias: [] },
  ],
  arquivo: { nome: "HORARIO_2026.pdf", bytes: 1234567, sha256: "a".repeat(64) },
}

function mockearRota(corpo: unknown, status = 200) {
  const fetchMock = vi.fn(async () =>
    new Response(JSON.stringify(corpo), {
      status,
      headers: { "content-type": "application/json" },
    }),
  )
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

function abrirEEnviar(nome: string) {
  render(
    <TooltipProvider>
      <ImportarPdfButton />
    </TooltipProvider>,
  )
  fireEvent.click(screen.getByRole("button", { name: /Importar PDF do horário oficial/ }))
  const campo = document.querySelector('input[type="file"]')!
  fireEvent.change(campo, {
    target: { files: [new File(["%PDF-1.7"], nome, { type: "application/pdf" })] },
  })
}

afterEach(() => {
  cleanup()
  resetarTurmas()
  resetarCadastro()
  resetarHorarioOficial()
  vi.unstubAllGlobals()
})

describe("ImportarPdfButton", () => {
  it("mostra a conferencia antes de gravar qualquer coisa", async () => {
    mockearRota(extracao)
    const antes = ultimaVersao().versao
    abrirEEnviar("HORARIO_2026.pdf")

    await waitFor(() => expect(screen.getByText(/PDF lido/)).toBeTruthy())
    expect(screen.getByText("711C")).toBeTruthy()
    expect(screen.getByText("MATEMÁTICA")).toBeTruthy()
    expect(screen.getByText(/1 página de capa ignorada/)).toBeTruthy()
    // nada foi gravado ainda: a versão continua a mesma do seed
    expect(ultimaVersao().versao).toBe(antes)
  })

  it("mostra pagina do PDF, local e o titulo verbatim, para conferir uma linha especifica", async () => {
    mockearRota(extracao)
    abrirEEnviar("HORARIO_2026.pdf")
    await waitFor(() => expect(screen.getByText(/PDF lido/)).toBeTruthy())

    expect(screen.getByText("Pg")).toBeTruthy()
    expect(screen.getByText("Local")).toBeTruthy()
    // O curso casado vem do cadastro; o titulo cru do PDF precisa aparecer ao lado.
    expect(screen.getByText(/no PDF: “QUÍMICA - 711C”/)).toBeTruthy()

    const celulas = [...document.querySelectorAll("tbody td")].map((td) => td.textContent)
    expect(celulas).toContain("2") // pagina onde a celula foi lida
    expect(celulas).toContain("—") // aula sem laboratorio/sala declarada
  })

  it("gravar escreve as aulas e registra a versao do horario", async () => {
    mockearRota(extracao)
    const antes = ultimaVersao().versao
    abrirEEnviar("HORARIO_2026.pdf")

    await waitFor(() => expect(screen.getByText(/PDF lido/)).toBeTruthy())
    fireEvent.click(screen.getByRole("button", { name: /Gravar 1 aula/ }))

    expect(turmasAtuais().map((t) => t.codigo)).toContain("711C")
    expect(ultimaVersao().versao).toBe(antes + 1)
    expect(ultimaVersao().mudancas.length).toBeGreaterThan(0)
  })

  it("mostra o problema e nao oferece gravar nada quando nenhuma aula passou", async () => {
    mockearRota({
      ...extracao,
      paginas: [
        { pagina: 1, titulo: "CURSO DE ARTESANATO", blocos: [], pendencias: [] },
        { pagina: 2, titulo: "ARTESANATO - 1º Período", blocos: [celula], pendencias: [] },
      ],
    })
    abrirEEnviar("HORARIO_2026.pdf")

    await waitFor(() => expect(screen.getByText(/não cadastrado/)).toBeTruthy())
    expect(screen.getByRole("button", { name: /Gravar 0 aulas/ }).hasAttribute("disabled")).toBe(true)
  })

  it("mostra a turma de grade vazia sem tratar como erro", async () => {
    mockearRota({
      ...extracao,
      paginas: [{ pagina: 1, titulo: "QUÍMICA - 2º Período", blocos: [], pendencias: [] }],
    })
    abrirEEnviar("HORARIO_2026.pdf")

    await waitFor(() => expect(screen.getByText(/grade vazia/)).toBeTruthy())
    expect(screen.getByText("QUÍMICA - 2º Período")).toBeTruthy()
  })

  it("recusa arquivo que nao e pdf sem chamar a rota", async () => {
    const fetchMock = mockearRota(extracao)
    render(
      <TooltipProvider>
        <ImportarPdfButton />
      </TooltipProvider>,
    )
    fireEvent.click(screen.getByRole("button", { name: /Importar PDF do horário oficial/ }))
    const campo = document.querySelector('input[type="file"]')!
    fireEvent.change(campo, {
      target: { files: [new File(["a,b"], "horario.csv", { type: "text/csv" })] },
    })

    await waitFor(() => expect(screen.getByText(/Envie o PDF/)).toBeTruthy())
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("junta descompasso de relogio num aviso so, nao em marca de revisao", async () => {
    mockearRota({
      ...extracao,
      paginas: [
        {
          pagina: 1,
          titulo: "QUÍMICA - 711C",
          blocos: [{ ...celula, faixas: [{ ordem: 1, turno: "Tarde", inicio: "13:00", fim: "13:50" }] }],
          pendencias: [],
        },
      ],
    })
    abrirEEnviar("HORARIO_2026.pdf")

    await waitFor(() => expect(screen.getByText(/relógio da margem diferente do semestre/)).toBeTruthy())
    expect(screen.queryByText(/a revisar/)).toBeNull()
  })

  it("mostra a mensagem de erro que a rota devolveu", async () => {
    mockearRota({ erro: "O PDF tem 6 páginas." }, 400)
    abrirEEnviar("HORARIO_2026.pdf")

    await waitFor(() => expect(screen.getByText(/O PDF tem 6 páginas/)).toBeTruthy())
  })
})
