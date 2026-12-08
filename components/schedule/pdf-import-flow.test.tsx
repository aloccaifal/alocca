import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ExtractionCancelled } from "@/lib/official-schedule/extractor"
import type { ConversionContext } from "@/lib/official-schedule/converter"
import { TooltipProvider } from "@/components/ui/tooltip"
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
  /** As páginas que a leitura devolve; sem elas, as de PAGES. */
  pages: null as unknown[] | null,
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
    const paginas = (reading.pages as typeof PAGES | null) ?? PAGES
    paginas.forEach((p, i) =>
      options?.onProgress?.({ pagesRead: i + 1, total: paginas.length, title: p.title }),
    )
    return {
      totalPages: paginas.length,
      paginas,
      arquivo: { nome: "HORARIO_2026.pdf", bytes: 1000, sha256: "a".repeat(64) },
    }
  },
}))

const pdf = new File(["x"], "HORARIO_2026.pdf", { type: "application/pdf" })

const semestre2026_2 = { codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" }

/** O cadastro do banco, como a página o lê: os cursos, as turmas, as faixas e as disciplinas fora da sala. */
const contexto: ConversionContext = {
  courses: [
    { sigla: "DS", nome: "Desenvolvimento de Sistemas", nivel: "Técnico integrado", bloco: null, inativo: false },
    { sigla: "QUI", nome: "Química", nivel: "Técnico integrado", bloco: null, inativo: false },
    { sigla: "EDI", nome: "Edificações", nivel: "Técnico integrado", bloco: null, inativo: false },
    { sigla: "ELE", nome: "Eletrotécnica", nivel: "Técnico integrado", bloco: null, inativo: false },
    { sigla: "LET", nome: "Letras", nivel: "Superior", bloco: null, inativo: false },
  ],
  classes: [],
  timeSlots: {
    Manhã: [1, 2, 3, 4, 5, 6].map((p) => ({ periodo: p, horario: ["7h00", "7h50", "8h40", "9h50", "10h40", "11h30"][p - 1] })),
    Tarde: [1, 2, 3, 4, 5, 6].map((p) => ({ periodo: p, horario: ["13h30", "14h20", "15h10", "16h20", "17h10", "18h00"][p - 1] })),
    Noite: [1, 2, 3, 4].map((p) => ({ periodo: p, horario: ["18h50", "19h40", "20h40", "21h30"][p - 1] })),
  },
  subjectsOutside: [],
}

const resultado = (extra: Record<string, unknown> = {}) => ({
  versao: 7,
  turmas: 5,
  mantidas: 120,
  encerradas: 3,
  novas: 5,
  inicio: "2026-09-01",
  pendencias: [],
  mudancas: [{ tipo: "incluida" as const, turma: { id: 1, nome: "914C Manhã" }, disciplina: "Matemática", antes: null, depois: "Segunda, 1ª aula", aulaId: null }],
  eventualidadesSemOcorrencia: [],
  ...extra,
})

const acoesFalsas = () => ({
  previa: vi.fn<(payload: unknown) => Promise<unknown>>(async () => ({ ok: true as const, dados: resultado({ versao: 7 }) })),
  importar: vi.fn<(payload: unknown) => Promise<unknown>>(async () => ({ ok: true as const, dados: resultado() })),
})
let acoes = acoesFalsas()
const onGravado = vi.fn()

function openFlow(semestre: typeof semestre2026_2 | null = semestre2026_2) {
  acoes = acoesFalsas()
  render(
    <TooltipProvider>
      <PdfImportFlow arquivo={pdf} onDiscard={vi.fn()} semestre={semestre} contexto={contexto} acoes={acoes as never} onGravado={onGravado} />
    </TooltipProvider>,
  )
}

async function upToPlan(semestre: typeof semestre2026_2 | null = semestre2026_2) {
  openFlow(semestre)
  fireEvent.click(screen.getByRole("button", { name: "Processar PDF" }))
  await waitFor(() => expect(screen.getByRole("button", { name: /^Importar tudo/ })).toBeTruthy())
}

/** O payload que foi para a prévia: o mesmo que vai para a gravação. */
const enviado = () => acoes.previa.mock.calls[0][0] as { escopo: string; valeAPartirDe?: string; semesterCode: string; lessons: { schoolClass: string; courseAcronym: string; courseName: string }[] }
const turmasEnviadas = () => [...new Set(enviado().lessons.map((l) => l.schoolClass))].sort()

/** Da prévia, confirma e espera a versão gravada. */
async function confirmar() {
  fireEvent.click(await screen.findByRole("button", { name: "Confirmar e gravar" }))
  await waitFor(() => expect(screen.getByText(/Versão \d+ registrada/)).toBeTruthy())
}

const button = (name: string | RegExp) => screen.getByRole("button", { name })

describe("ImportarPdfFluxo: ler", () => {
  afterEach(() => {
    cleanup()
    Object.assign(reading, { calls: 0, aborted: false, slow: false, failure: null })
  })

  it("não lê nada antes de a pessoa apertar Processar PDF", async () => {
    openFlow()
    expect(reading.calls).toBe(0)
    fireEvent.click(button("Processar PDF"))
    // O leitor (e o pdfjs) só carrega depois do clique.
    await waitFor(() => expect(reading.calls).toBe(1))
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

  it("importar tudo manda o curso marcado para o serviço criar e todas as turmas que ficaram com curso", async () => {
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    await screen.findByRole("button", { name: "Confirmar e gravar" })
    // O PDF escreve MECÂNICA; o curso vai com o nome como se escreve, e o serviço o cadastra junto.
    expect(enviado().lessons.find((l) => l.schoolClass === "311C")).toMatchObject({ courseAcronym: "MECANICA", courseName: "Mecânica" })
    // 914C, 431C, 512C já tinham curso; 311C ganhou o curso agora; 441C é a Eletrotécnica. 700C não tem grade.
    expect(turmasEnviadas()).toEqual(["311C", "431C", "441C", "512C", "914C"])
    expect(screen.getByText(/Cursos que serão criados: ELETROTE, MECANICA\./)).toBeTruthy()
    expect(acoes.importar).not.toHaveBeenCalled()
  })

  it("desmarcar um curso deixa as turmas dele fora, sem criar o curso", async () => {
    await upToPlan()
    fireEvent.click(screen.getByRole("checkbox", { name: "cadastrar MECÂNICA" }))
    fireEvent.click(button(/^Importar tudo/))
    await screen.findByRole("button", { name: "Confirmar e gravar" })
    expect(turmasEnviadas()).not.toContain("311C")
    expect(enviado().lessons.some((l) => l.courseAcronym === "MECANICA")).toBe(false)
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
    await screen.findByRole("button", { name: "Confirmar e gravar" })
    expect(enviado().lessons.find((l) => l.schoolClass === "441C")?.courseAcronym).toBe("ELE")
    expect(enviado().lessons.some((l) => l.courseAcronym === "ELETROTE")).toBe(false)
  })

  it("relatório lista como pendência só a célula ambígua, não o desacordo de relógio", async () => {
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    await confirmar()
    expect(screen.getByText(/turma tem célula que precisa ser conferida/)).toBeTruthy()
    expect(screen.getByRole("button", { name: "512C · Manhã" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: /^431C/ })).toBeNull()
  })
})

describe("ImportarPdfFluxo: revisar turma por turma", () => {
  afterEach(() => {
    cleanup()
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
    await screen.findByRole("button", { name: "Confirmar e gravar" })
    expect(turmasEnviadas()).toEqual(["914C"])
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

describe("ImportarPdfFluxo: prévia e gravação no banco", () => {
  afterEach(() => {
    cleanup()
    onGravado.mockClear()
    Object.assign(reading, { calls: 0, aborted: false, slow: false, failure: null })
  })

  it("manda escopo completo, a data e o semestre de trabalho no Importar tudo", async () => {
    await upToPlan()
    fireEvent.change(screen.getByLabelText("Vale a partir de"), { target: { value: "2026-09-01" } })
    fireEvent.click(button(/^Importar tudo/))
    await screen.findByRole("button", { name: "Confirmar e gravar" })
    expect(enviado()).toMatchObject({ escopo: "completo", valeAPartirDe: "2026-09-01", semesterCode: "2026.2" })
  })

  it("sem data, deixa o servidor decidir", async () => {
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    await screen.findByRole("button", { name: "Confirmar e gravar" })
    expect(enviado()).not.toHaveProperty("valeAPartirDe")
  })

  it("importar tudo que deixa turma de fora manda parcial, para não encerrar a turma", async () => {
    await upToPlan()
    fireEvent.click(screen.getByRole("checkbox", { name: "cadastrar MECÂNICA" }))
    fireEvent.click(button(/^Importar tudo/))
    await screen.findByRole("button", { name: "Confirmar e gravar" })
    expect(enviado()).toMatchObject({ escopo: "parcial" })
  })

  it("a prévia mostra as mudanças do serviço e nada é gravado antes de confirmar", async () => {
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    expect(await screen.findByText("Prévia da versão 7: nada foi gravado ainda.")).toBeTruthy()
    expect(screen.getByRole("row", { name: /Matemática/ }).textContent).toContain("Segunda, 1ª aula")
    expect(acoes.importar).not.toHaveBeenCalled()
  })

  it("confirmar grava o mesmo payload da prévia, mostra o resumo e avisa a tela", async () => {
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    await confirmar()
    expect(acoes.importar.mock.calls[0][0]).toEqual(acoes.previa.mock.calls[0][0])
    expect(screen.getByText("Vale a partir de 01/09/2026 · 120 mantidas · 3 encerradas · 5 novas")).toBeTruthy()
    expect(onGravado).toHaveBeenCalledWith(expect.objectContaining({ versao: 7 }))
  })

  it("mostra as pendências da versão gravada", async () => {
    await upToPlan()
    acoes.importar.mockResolvedValueOnce({
      ok: true,
      dados: resultado({ pendencias: [{ turma: "914C Manhã", disciplina: "Física", dia: "Quarta", faixas: [1, 2], motivo: "aula_manual", aulaManualId: 9 }] }),
    })
    fireEvent.click(button(/^Importar tudo/))
    await confirmar()
    expect(screen.getByText("1 aula do PDF não entrou.")).toBeTruthy()
  })

  it("a recusa da prévia fica no plano, com o motivo", async () => {
    await upToPlan()
    acoes.previa.mockResolvedValueOnce({ ok: false, motivo: "A data fica depois do fim do semestre 2026.2." } as never)
    fireEvent.click(button(/^Importar tudo/))
    expect(await screen.findByText("A data fica depois do fim do semestre 2026.2.")).toBeTruthy()
    expect(button(/^Importar tudo/)).toBeTruthy()
  })

  it("a recusa da gravação fica na prévia, com o motivo, e nada é registrado", async () => {
    await upToPlan()
    acoes.importar.mockResolvedValueOnce({ ok: false, motivo: "O semestre 2026.2 já foi encerrado." } as never)
    fireEvent.click(button(/^Importar tudo/))
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar e gravar" }))
    expect(await screen.findByText("O semestre 2026.2 já foi encerrado.")).toBeTruthy()
    expect(screen.queryByText(/registrada/)).toBeNull()
    expect(onGravado).not.toHaveBeenCalled()
  })

  it("voltar ao plano desiste da prévia", async () => {
    await upToPlan()
    fireEvent.click(button(/^Importar tudo/))
    fireEvent.click(await screen.findByRole("button", { name: "Voltar ao plano" }))
    expect(button(/^Importar tudo/)).toBeTruthy()
  })

  it("sem semestre de trabalho, não pede prévia e diz onde marcar um", async () => {
    await upToPlan(null)
    fireEvent.click(button(/^Importar tudo/))
    expect(await screen.findByText(/Nenhum semestre de trabalho/)).toBeTruthy()
    expect(acoes.previa).not.toHaveBeenCalled()
  })
})

describe("ImportarPdfFluxo: células a conferir e correção na prévia", () => {
  afterEach(() => {
    cleanup()
    Object.assign(reading, { calls: 0, aborted: false, slow: false, failure: null, pages: null })
  })

  it("RF022: dadas 3 células não reconhecidas, quando a leitura termina, elas aparecem listadas, e nada é gravado até confirmar", async () => {
    reading.pages = [
      page(1, "QUÍMICA-914C", [
        cell("Segunda", "Manhã", 1, "07:00", true),
        cell("Terça", "Manhã", 2, "07:50", true),
        cell("Quarta", "Manhã", 3, "08:40", true),
        cell("Quinta"),
      ]),
      // Uma página que o leitor não reconhece: sem título de curso.
      page(2, ""),
    ]
    await upToPlan()
    expect(screen.getByText("3 células a conferir")).toBeTruthy()
    const linhas = within(screen.getByRole("table", { name: "Células a conferir" }))
      .getAllByRole("row")
      .slice(1)
      .map((r) => [...r.querySelectorAll("td")].slice(0, 4).map((td) => td.textContent))
    expect(linhas).toEqual([
      ["1", "914C · Manhã", "Segunda", "1ª"],
      ["1", "914C · Manhã", "Terça", "2ª"],
      ["1", "914C · Manhã", "Quarta", "3ª"],
    ])
    expect(screen.getByText("1 página não reconhecida")).toBeTruthy()
    expect(screen.getByRole("table", { name: "Páginas não reconhecidas" }).textContent).toContain("Página sem título de curso.")
    expect(acoes.previa).not.toHaveBeenCalled()
    expect(acoes.importar).not.toHaveBeenCalled()

    // Na prévia, a lista continua antes de Confirmar e gravar, e nada foi gravado ainda.
    fireEvent.click(button(/^Importar tudo/))
    await screen.findByRole("button", { name: "Confirmar e gravar" })
    expect(screen.getByText("3 células a conferir")).toBeTruthy()
    expect(screen.getByRole("table", { name: "Páginas não reconhecidas" })).toBeTruthy()
    expect(acoes.importar).not.toHaveBeenCalled()
    await confirmar()
    expect(acoes.importar).toHaveBeenCalledTimes(1)
  })

  it("RF023: o docente lido errado, corrigido na prévia, é gravado corrigido na confirmação", async () => {
    await upToPlan()
    fireEvent.click(button("Revisar turma por turma"))
    await waitFor(() => expect(screen.getByText("1 de 6")).toBeTruthy())
    // 914C, segunda, 1ª aula: o leitor leu INGRID SAMPAIO; o docente é outro.
    fireEvent.click(button("Corrigir MATEMÁTICA de Segunda, 1ª aula"))
    fireEvent.change(await screen.findByLabelText("Docente"), { target: { value: "INGRID SAMPAIO ALVES" } })
    fireEvent.click(button("Aplicar à prévia"))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(screen.getByText("corrigida")).toBeTruthy()
    expect(screen.getByText("INGRID SAMPAIO ALVES")).toBeTruthy()

    fireEvent.click(button("Voltar ao plano"))
    fireEvent.click(button(/^Importar tudo/))
    await confirmar()
    const gravado = acoes.importar.mock.calls[0][0] as { lessons: { schoolClass: string; docente: string | null }[] }
    expect(gravado.lessons.filter((l) => l.schoolClass === "914C").map((l) => l.docente)).toEqual(["Ingrid Sampaio Alves"])
  })

  it("RF023: a célula não reconhecida se corrige na lista, com disciplina, faixa e laboratório, e continua listada como corrigida", async () => {
    await upToPlan()
    fireEvent.click(button("Corrigir a célula da 512C, Quinta, 1ª aula"))
    fireEvent.change(await screen.findByLabelText("Disciplina"), { target: { value: "LÍNGUA PORTUGUESA" } })
    fireEvent.change(screen.getByLabelText("Faixa de horário"), { target: { value: "2" } })
    fireEvent.change(screen.getByLabelText("Laboratório"), { target: { value: "LAB. 1-02 (40)" } })
    fireEvent.click(button("Aplicar à prévia"))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    const linha = within(screen.getByRole("table", { name: "Células a conferir" })).getAllByRole("row")[1]
    expect(linha.textContent).toContain("LÍNGUA PORTUGUESA")
    expect(linha.textContent).toContain("2ª")
    expect(linha.textContent).toContain("corrigida")

    fireEvent.click(button(/^Importar tudo/))
    await screen.findByRole("button", { name: "Confirmar e gravar" })
    const enviada = (acoes.previa.mock.calls[0][0] as { lessons: { schoolClass: string; order: number; disciplina: string; lab: string | null }[] }).lessons.filter(
      (l) => l.schoolClass === "512C",
    )
    expect(enviada.map((l) => [l.order, l.disciplina, l.lab])).toEqual([[2, "Língua Portuguesa", "LAB. 1-02 (40)"]])
  })

  it("RF023: a célula com dois grupos mostra os dois na correção, e o docente corrigido de um vai para a gravação sem perder o outro", async () => {
    // Como o leitor juntou a 912C na terça: POO em dois laboratórios, a primeira linha marcada para revisar.
    const grupo = (docente: string, lab: string, review: boolean) => ({
      ...cell("Terça"),
      disciplina: "PROGRAMAÇÃO ORIENTADA A OBJETOS",
      teachers: [docente],
      lab,
      originalRows: ["PROGRAMAÇÃO ORIENTADA A OBJETOS", docente, lab],
      review,
    })
    reading.pages = [
      {
        pagina: 58,
        title: "DESENVOLVIMENTO DE SISTEMAS-912C",
        blocks: [grupo("RICARDO RUBENS", "LAB. 1-02 (40)", true), grupo("TAMER STEFNI", "LAB. 1-08 (20)", false)],
        pending: [],
      },
    ]
    await upToPlan()
    fireEvent.click(button("Corrigir a célula da 912C, Terça, 1ª aula"))
    const dialogo = await screen.findByRole("dialog")
    const docente = (n: number) => within(within(dialogo).getByRole("group", { name: `Grupo ${n}` })).getByLabelText("Docente") as HTMLInputElement
    expect([docente(1).value, docente(2).value]).toEqual(["RICARDO RUBENS", "TAMER STEFNI"])
    fireEvent.change(docente(2), { target: { value: "TAMER STEFANI" } })
    fireEvent.click(button("Aplicar à prévia"))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

    fireEvent.click(button(/^Importar tudo/))
    await screen.findByRole("button", { name: "Confirmar e gravar" })
    const enviada = (acoes.previa.mock.calls[0][0] as { lessons: { schoolClass: string; docente: string | null; lab: string | null }[] }).lessons.filter(
      (l) => l.schoolClass === "912C",
    )
    expect(enviada.map((l) => [l.docente, l.lab])).toEqual([
      ["Ricardo Rubens", "LAB. 1-02 (40)"],
      ["Tamer Stefani", "LAB. 1-08 (20)"],
    ])
  })
})
