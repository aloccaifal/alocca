import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ExtractionCancelled } from "@/lib/official-schedule/extractor"
import { resetarTurmas } from "../classes/store"
import { cursosAtuais, resetarCadastro } from "../registry/registry-store"
import { resetOfficialSchedule, latestVersion } from "./schedule-store"
import { PdfImportFlow } from "./pdf-import-flow"

const cell = (
  day: string,
  shift: "Manhã" | "Tarde" = "Manhã",
  order = 1,
  start = "07:00",
  ambiguous = false,
) => ({
  dia: day,
  timeSlots: [{ order, turno: shift, inicio: start, fim: "07:50" }],
  disciplina: "MATEMÁTICA",
  teachers: ["INGRID SAMPAIO"],
  lab: null,
  originalRows: ["MATEMÁTICA", "INGRID SAMPAIO"],
  review: ambiguous,
  bbox: [0, 0, 10, 10] as [number, number, number, number],
})

const page = (n: number, title: string, blocks: ReturnType<typeof cell>[] = []) => ({
  pagina: n,
  title: title,
  blocks: blocks,
  pending: [],
})

// Com o cadastro semeado (DS, EDI, ELE, QUI, ECV, TUR, LET) isto dá: turma limpa, turma com
// relógio diferente, turma de curso faltando COM grade, turma de curso faltando SEM grade, e uma
// turma com célula ambígua.
const PAGES = [
  page(1, "QUÍMICA-914C", [cell("Segunda")]),
  page(2, "EDIFICAÇÕES-431C", [cell("Terça", "Tarde", 1, "13:00")]),
  page(3, "MECÂNICA-311C", [cell("Quarta")]),
  page(4, "ARTESANATO-700C"),
  page(5, "LETRAS-512C", [cell("Quinta", "Manhã", 1, "07:00", true)]),
  // O PDF real escreve ELETROTÉNICA sem o T: não casa exato, mas é a Eletrotécnica semeada.
  page(6, "ELETROTÉNICA-441C", [cell("Sexta")]),
]

const reading = vi.hoisted(() => ({
  calls: 0,
  aborted: false,
  slow: false,
  failure: null as string | null,
}))

vi.mock("@/lib/official-schedule/reading", () => ({
  readLocalPdf: async (
    _file: unknown,
    _pages: string,
    options?: {
      onProgress?: (p: { pagesRead: number; total: number; title: string | null }) => void
      signal?: AbortSignal
    },
  ) => {
    reading.calls += 1
    if (reading.failure) throw new Error(reading.failure)
    if (reading.slow) {
      options?.onProgress?.({ pagesRead: 2, total: 6, title: null })
      await new Promise<void>((resolve, reject) => {
        const signal = options?.signal
        if (!signal) return resolve()
        if (signal.aborted) return reject(new ExtractionCancelled("cancelada"))
        signal.addEventListener(
          "abort",
          () => {
            reading.aborted = true
            reject(new ExtractionCancelled("cancelada"))
          },
          { once: true },
        )
      })
      throw new ExtractionCancelled("cancelada")
    }
    PAGES.forEach((p, i) =>
      options?.onProgress?.({ pagesRead: i + 1, total: PAGES.length, title: p.title }),
    )
    return {
      totalPages: PAGES.length,
      paginas: PAGES,
      arquivo: { nome: "HORARIO_2026.pdf", bytes: 1000, sha256: "a".repeat(64) },
    }
  },
}))

const pdf = new File(["x"], "HORARIO_2026.pdf", { type: "application/pdf" })

function openFlow() {
  render(<PdfImportFlow arquivo={pdf} onDiscard={vi.fn()} />)
}

async function upToPlan() {
  openFlow()
  fireEvent.click(screen.getByRole("button", { name: "Processar PDF" }))
  await waitFor(() => expect(screen.getByRole("button", { name: /^Importar tudo/ })).toBeTruthy())
}

const button = (name: string | RegExp) => screen.getByRole("button", { name })

describe("ImportarPdfFluxo: ler", () => {
  afterEach(() => {
    cleanup()
    resetarCadastro()
    resetarTurmas()
    resetOfficialSchedule()
    Object.assign(reading, { calls: 0, aborted: false, slow: false, failure: null })
  })

  it("não lê nada antes de a pessoa apertar Processar PDF", () => {
    openFlow()
    expect(reading.calls).toBe(0)
    fireEvent.click(button("Processar PDF"))
    expect(reading.calls).toBe(1)
  })

  it("mostra lidas sobre total enquanto lê", async () => {
    reading.slow = true
    openFlow()
    fireEvent.click(button("Processar PDF"))
    await waitFor(() => expect(screen.getByText("2 de 6 páginas")).toBeTruthy())
  })

  it("cancelar interrompe a leitura e devolve para o arquivo", async () => {
    reading.slow = true
    openFlow()
    fireEvent.click(button("Processar PDF"))
    await waitFor(() => expect(screen.getByText("2 de 6 páginas")).toBeTruthy())
    fireEvent.click(button("Cancelar leitura"))
    await waitFor(() => expect(button("Processar PDF")).toBeTruthy())
    expect(reading.aborted).toBe(true)
  })

  it("mostra a mensagem de erro de quem escolheu o arquivo, sem sumir com ela", async () => {
    reading.failure = "PDF protegido por senha."
    openFlow()
    fireEvent.click(button("Processar PDF"))
    await waitFor(() => expect(screen.getByText(/PDF protegido por senha/)).toBeTruthy())
    expect(button("Processar PDF")).toBeTruthy()
  })
})

describe("ImportarPdfFluxo: plano de importação", () => {
  afterEach(() => {
    cleanup()
    resetarCadastro()
    resetarTurmas()
    resetOfficialSchedule()
    Object.assign(reading, { calls: 0, aborted: false, slow: false, failure: null })
  })

  it("diz o que entra e oferece o curso faltando com sigla sugerida, já marcada", async () => {
    await upToPlan()
    expect(screen.getByText(/turmas com curso cadastrado/)).toBeTruthy()
    expect(screen.getByRole("checkbox", { name: "cadastrar MECÂNICA" })).toBeTruthy()
    expect((screen.getByRole("checkbox", { name: "cadastrar MECÂNICA" }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText("sigla de MECÂNICA") as HTMLInputElement).value).toBe("MECANICA")
  })

  it("turma anunciada sem nenhuma aula não vira oferta de cadastro", async () => {
    await upToPlan()
    expect(screen.queryByRole("checkbox", { name: "cadastrar ARTESANATO" })).toBeNull()
    expect(screen.getByText(/1 turma anunciada sem nenhuma aula/)).toBeTruthy()
  })

  it("importar tudo cria os cursos marcados e grava tudo que ficou com curso", async () => {
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText(/Versão \d+ registrada/)).toBeTruthy())
    expect(cursosAtuais().some((c) => c.sigla === "MECANICA")).toBe(true)
    // 914C, 431C, 512C já tinham curso; 311C ganhou o curso agora. 700C não tem grade.
    expect([...new Set(latestVersion().mudancas.map((m) => m.turma))].sort()).toEqual([
      "311C",
      "431C",
      "441C",
      "512C",
      "914C",
    ])
  })

  it("desmarcar um curso deixa as turmas dele fora da escrita, sem criar o curso", async () => {
    await upToPlan()
    fireEvent.click(screen.getByRole("checkbox", { name: "cadastrar MECÂNICA" }))
    fireEvent.click(button(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText(/Versão \d+ registrada/)).toBeTruthy())
    expect(cursosAtuais().some((c) => c.sigla === "MECANICA")).toBe(false)
    expect(latestVersion().mudancas.map((m) => m.turma)).not.toContain("311C")
  })

  it("oferece o curso que já existe no cadastro, escrito de outro jeito no PDF", async () => {
    await upToPlan()
    expect(screen.getByText(/parece ser/)).toBeTruthy()
    expect(screen.getByRole("button", { name: "usar ELE" })).toBeTruthy()
  })

  it("vincular em vez de criar escreve a turma no curso existente e não cria sigla nova", async () => {
    await upToPlan()
    fireEvent.click(screen.getByRole("button", { name: "usar ELE" }))
    fireEvent.click(button(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText(/Versão \d+ registrada/)).toBeTruthy())
    expect(cursosAtuais().some((c) => c.sigla === "ELETROTE")).toBe(false)
    expect(latestVersion().mudancas.map((m) => m.turma)).toContain("441C")
    expect(cursosAtuais().find((c) => c.sigla === "ELE")).toBeTruthy()
  })

  it("relatório lista como pendência só a célula ambígua, não o desacordo de relógio", async () => {
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText(/Versão \d+ registrada/)).toBeTruthy())
    expect(screen.getByText(/turma tem célula que precisa ser conferida/)).toBeTruthy()
    expect(screen.getByRole("button", { name: "512C · Manhã" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: /^431C/ })).toBeNull()
  })
})

describe("ImportarPdfFluxo: revisar turma por turma", () => {
  afterEach(() => {
    cleanup()
    resetarCadastro()
    resetarTurmas()
    resetOfficialSchedule()
    Object.assign(reading, { calls: 0, aborted: false, slow: false, failure: null })
  })

  async function upToClasses() {
    await upToPlan()
    fireEvent.click(button("Revisar turma por turma"))
    await waitFor(() => expect(screen.getByText("1 de 6")).toBeTruthy())
  }

  it("grava só as turmas aprovadas e nenhuma outra", async () => {
    await upToClasses()
    fireEvent.click(button("Aprovar turma"))
    fireEvent.click(button("Gravar só as aprovadas"))
    await waitFor(() => expect(screen.getByText(/Versão \d+ registrada/)).toBeTruthy())
    expect([...new Set(latestVersion().mudancas.map((m) => m.turma))]).toEqual(["914C"])
  })

  it("turma pulada não volta aprovada no lote", async () => {
    await upToClasses()
    fireEvent.click(button("Pular turma"))
    fireEvent.click(button(/Aprovar as \d+ sem problema/))
    expect(screen.getByText(/Pulada/)).toBeTruthy()
    expect(screen.queryByText(/Aprovada/)).toBeNull()
  })

  it("navegação troca de turma e o contador acompanha", async () => {
    await upToClasses()
    fireEvent.click(button("Próxima turma"))
    await waitFor(() => expect(screen.getByText("2 de 6")).toBeTruthy())
    expect(screen.getByText("431C")).toBeTruthy()
  })
})
