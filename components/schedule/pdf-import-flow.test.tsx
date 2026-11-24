import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ExtractionCancelled } from "@/lib/official-schedule/extractor"
import { importarHorarioAction, lerHorarioDoBancoAction } from "@/lib/official-schedule/actions"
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

vi.mock("@/lib/official-schedule/actions", () => ({
  importarHorarioAction: vi.fn(),
  lerHorarioDoBancoAction: vi.fn(),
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

const semestre2026_2 = { codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" }

function openFlow(semestre: typeof semestre2026_2 | null = semestre2026_2) {
  render(<PdfImportFlow arquivo={pdf} onDiscard={vi.fn()} semestre={semestre} />)
}

async function upToPlan(semestre: typeof semestre2026_2 | null = semestre2026_2) {
  openFlow(semestre)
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
    // O PDF escreve MECÂNICA; o cadastro guarda o nome como se escreve.
    expect(cursosAtuais().find((c) => c.sigla === "MECANICA")?.nome).toBe("Mecânica")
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

describe("ImportarPdfFluxo: gravar no banco", () => {
  type Call = { method: "POST" | "GET"; body: Record<string, unknown> | null }
  let calls: Call[] = []

  /** O que a action responde: 2xx é o resumo gravado, 4xx é recusa do serviço, 5xx é falha do banco. */
  function resposta(answer: { status: number; body: Record<string, unknown> }) {
    const { reason, ...dados } = answer.body
    delete dados.ok
    if (answer.status < 300) return { ok: true as const, dados }
    const motivo = String(reason)
    return answer.status < 500 ? { ok: false as const, motivo } : { ok: false as const, motivo, interna: true as const }
  }

  const horarioDoBanco = { horario: { versao: 7, lessons: [], classes: [], arquivo: null, importedAt: null }, versoes: [] }

  function serve(post: { status: number; body: Record<string, unknown> }) {
    calls = []
    vi.mocked(importarHorarioAction).mockImplementation(async (payload) => {
      calls.push({ method: "POST", body: payload as unknown as Record<string, unknown> })
      return resposta(post) as never
    })
    vi.mocked(lerHorarioDoBancoAction).mockImplementation(async () => {
      calls.push({ method: "GET", body: null })
      return { ok: true, dados: horarioDoBanco } as never
    })
  }

  const ok = (extra: Record<string, unknown> = {}) => ({
    status: 200,
    body: { ok: true, versao: 7, turmas: 5, mantidas: 120, encerradas: 3, novas: 5, inicio: "2026-09-01", pendencias: [], ...extra },
  })
  const post = () => calls.find((c) => c.method === "POST")!

  afterEach(() => {
    vi.resetAllMocks()
    cleanup()
    resetarCadastro()
    resetarTurmas()
    resetOfficialSchedule()
    Object.assign(reading, { calls: 0, aborted: false, slow: false, failure: null })
  })

  it("manda escopo completo e a data no Importar tudo", async () => {
    serve(ok())
    await upToPlan()
    fireEvent.change(screen.getByLabelText("Vale a partir de"), { target: { value: "2026-09-01" } })
    fireEvent.click(button(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText("Versão 7 registrada.")).toBeTruthy())
    expect(post().body).toMatchObject({ escopo: "completo", valeAPartirDe: "2026-09-01" })
  })

  it("sem data, deixa o servidor decidir", async () => {
    serve(ok())
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText("Versão 7 registrada.")).toBeTruthy())
    expect(post().body).not.toHaveProperty("valeAPartirDe")
  })

  it("importar tudo que deixa turma de fora manda parcial, para não encerrar a turma", async () => {
    serve(ok())
    await upToPlan()
    fireEvent.click(screen.getByRole("checkbox", { name: "cadastrar MECÂNICA" }))
    fireEvent.click(button(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText("Versão 7 registrada.")).toBeTruthy())
    expect(post().body).toMatchObject({ escopo: "parcial" })
  })

  it("gravar só as aprovadas manda escopo parcial", async () => {
    serve(ok())
    await upToPlan()
    fireEvent.click(button("Revisar turma por turma"))
    fireEvent.click(button("Aprovar turma"))
    fireEvent.click(button("Gravar só as aprovadas"))
    await waitFor(() => expect(screen.getByText("Versão 7 registrada.")).toBeTruthy())
    expect(post().body).toMatchObject({ escopo: "parcial" })
  })

  it("mostra o resumo e as pendências", async () => {
    serve(
      ok({
        pendencias: [
          { turma: "914C Manhã", disciplina: "Física", dia: "Quarta", faixas: [1, 2], motivo: "aula_manual", aulaManualId: 9 },
          { turma: "914C Manhã", disciplina: "Química", dia: "Quinta", faixas: [3], motivo: "choque_no_pdf", aulaManualId: null },
        ],
      }),
    )
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText("Versão 7 registrada.")).toBeTruthy())
    expect(screen.getByText("Vale a partir de 01/09/2026 · 120 mantidas · 3 encerradas · 5 novas")).toBeTruthy()
    expect(screen.getByText("2 aulas do PDF não entraram.")).toBeTruthy()
    expect(screen.getByText("914C Manhã · Física · Quarta 1ª–2ª: a turma tem aula feita à mão nesse horário ou nessa disciplina")).toBeTruthy()
    expect(screen.getByText("914C Manhã · Química · Quinta 3ª: o PDF põe outra aula da turma nessa faixa")).toBeTruthy()
  })

  it("recusa do servidor fica na etapa e mostra o motivo", async () => {
    serve({ status: 422, body: { ok: false, reason: "A data fica depois do fim do semestre 2026.1." } })
    await upToPlan()
    const before = latestVersion()
    fireEvent.click(button(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText("A data fica depois do fim do semestre 2026.1.")).toBeTruthy())
    expect(screen.queryByText(/registrada/)).toBeNull()
    expect(button(/^Importar tudo/)).toBeTruthy()
    expect(latestVersion()).toBe(before)
    // O curso marcado para cadastrar não fica: a importação que o criaria foi recusada.
    expect(cursosAtuais().some((c) => c.sigla === "MECANICA")).toBe(false)
  })

  it("banco fora: segue só na memória e avisa que não gravou", async () => {
    serve({ status: 500, body: { ok: false, reason: "Falha ao gravar no banco." } })
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText(/Não gravou no banco \(Falha ao gravar no banco\.\)/)).toBeTruthy())
    expect(calls.some((c) => c.method === "GET")).toBe(false)
  })

  it("manda o semestre de trabalho que a página leu do banco", async () => {
    serve(ok())
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText("Versão 7 registrada.")).toBeTruthy())
    expect(post().body).toMatchObject({ semesterCode: "2026.2", semesterStart: "2026-08-03", semesterEnd: "2026-12-18" })
  })

  it("sem semestre de trabalho, não grava e diz onde marcar um", async () => {
    serve(ok())
    await upToPlan(null)
    fireEvent.click(button(/^Importar tudo/))
    expect(await screen.findByText(/Nenhum semestre de trabalho/)).toBeTruthy()
    expect(calls).toEqual([])
  })

  it("gravou mas não releu o banco: avisa e oferece reler", async () => {
    serve(ok())
    vi.mocked(lerHorarioDoBancoAction).mockResolvedValue({ ok: false, motivo: "Falha ao gravar no banco.", interna: true })
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText("Versão 7 registrada.")).toBeTruthy())
    expect(screen.getByText(/não deu para reler o horário do banco/)).toBeTruthy()
    expect(button("Reler o horário do banco")).toBeTruthy()
  })

  it("depois de gravar, relê o banco", async () => {
    serve(ok())
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText("Versão 7 registrada.")).toBeTruthy())
    const order = calls.map((c) => c.method)
    expect(order.indexOf("GET")).toBeGreaterThan(order.indexOf("POST"))
  })
})
