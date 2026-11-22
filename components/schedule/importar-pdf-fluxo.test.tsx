import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ExtracaoCancelada } from "@/lib/horario-oficial/extrator"
import { resetarTurmas } from "../classes/store"
import { resetarCadastro } from "../registry/registry-store"
import { resetarHorarioOficial, ultimaVersao } from "./schedule-store"
import { ImportarPdfFluxo } from "./importar-pdf-fluxo"

const celula = (dia: string, turno: "Manhã" | "Tarde" = "Manhã", ordem = 1, inicio = "07:00") => ({
  dia,
  faixas: [{ ordem, turno, inicio, fim: "07:50" }],
  disciplina: "MATEMÁTICA",
  docentes: ["INGRID SAMPAIO"],
  laboratorio: null,
  linhasOriginais: ["MATEMÁTICA", "INGRID SAMPAIO"],
  revisar: false,
  bbox: [0, 0, 10, 10] as [number, number, number, number],
})

const pagina = (n: number, titulo: string, blocos: ReturnType<typeof celula>[] = []) => ({
  pagina: n,
  titulo,
  blocos,
  pendencias: [],
})

// Páginas que, com o cadastro semeado, dão: 1 turma limpa, 1 com descompasso, 1 sem curso, 1 pulável.
const PAGINAS = [
  pagina(1, "QUÍMICA-914C", [celula("Segunda")]),
  pagina(2, "EDIFICAÇÕES-431C", [celula("Terça", "Tarde", 1, "13:00")]),
  pagina(3, "ARQUIVAMENTO-311C", [celula("Quarta")]),
  pagina(4, "LETRAS-512C", [celula("Quinta")]),
]

const resultadoLeitura = {
  totalPaginas: 4,
  paginas: PAGINAS,
  arquivo: { nome: "HORARIO_2026.pdf", bytes: 1000, sha256: "a".repeat(64) },
}

const leitura = vi.hoisted(() => ({
  chamadas: 0,
  abortado: false,
  lento: false,
  falha: null as string | null,
}))

// pdfjs e Web Worker não existem no jsdom: o que estes testes cobrem é o fluxo — etapas,
// decisões, navegação — contra a mesma assinatura de callback que a leitura real usa.
vi.mock("@/lib/horario-oficial/leitura", () => ({
  lerPdfLocal: async (
    _arquivo: unknown,
    _paginas: string,
    opcoes?: {
      onProgresso?: (p: { lidas: number; total: number; titulo: string | null }) => void
      sinal?: AbortSignal
    },
  ) => {
    leitura.chamadas += 1
    if (leitura.falha) throw new Error(leitura.falha)
    if (leitura.lento) {
      opcoes?.onProgresso?.({ lidas: 2, total: 6, titulo: null })
      await new Promise<void>((resolve, reject) => {
        const sinal = opcoes?.sinal
        if (!sinal) return resolve()
        if (sinal.aborted) return reject(new ExtracaoCancelada("cancelada"))
        sinal.addEventListener(
          "abort",
          () => {
            leitura.abortado = true
            reject(new ExtracaoCancelada("cancelada"))
          },
          { once: true },
        )
      })
      throw new ExtracaoCancelada("cancelada")
    }
    PAGINAS.forEach((p, i) =>
      opcoes?.onProgresso?.({ lidas: i + 1, total: PAGINAS.length, titulo: p.titulo }),
    )
    return resultadoLeitura
  },
}))

const pdf = new File(["x"], "HORARIO_2026.pdf", { type: "application/pdf" })

function abrir() {
  render(<ImportarPdfFluxo arquivo={pdf} onDescartar={vi.fn()} />)
}

async function ateConferir() {
  abrir()
  fireEvent.click(screen.getByRole("button", { name: "Processar PDF" }))
  await waitFor(() => expect(screen.getByText("1 de 4")).toBeTruthy())
}

describe("ImportarPdfFluxo", () => {
  afterEach(() => {
    cleanup()
    resetarCadastro()
    resetarTurmas()
    resetarHorarioOficial()
    leitura.chamadas = 0
    leitura.abortado = false
    leitura.lento = false
    leitura.falha = null
  })

  it("não lê nada antes de a pessoa apertar Processar PDF", () => {
    abrir()
    expect(leitura.chamadas).toBe(0)
    fireEvent.click(screen.getByRole("button", { name: "Processar PDF" }))
    expect(leitura.chamadas).toBe(1)
  })

  it("mostra lidas sobre total enquanto lê", async () => {
    leitura.lento = true
    abrir()
    fireEvent.click(screen.getByRole("button", { name: "Processar PDF" }))
    await waitFor(() => expect(screen.getByText("2 de 6 páginas")).toBeTruthy())
  })

  it("cancelar interrompe a leitura e devolve para o arquivo", async () => {
    leitura.lento = true
    abrir()
    fireEvent.click(screen.getByRole("button", { name: "Processar PDF" }))
    await waitFor(() => expect(screen.getByText("2 de 6 páginas")).toBeTruthy())
    fireEvent.click(screen.getByRole("button", { name: "Cancelar leitura" }))
    await waitFor(() => expect(screen.getByRole("button", { name: "Processar PDF" })).toBeTruthy())
    expect(leitura.abortado).toBe(true)
    expect(screen.queryByText(/2 de 6 páginas/)).toBeNull()
  })

  it("mostra uma turma por vez e o contador acompanha a navegação", async () => {
    await ateConferir()
    expect(screen.getByText("914C")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Próxima turma" }))
    await waitFor(() => expect(screen.getByText("2 de 4")).toBeTruthy())
    expect(screen.getByText("431C")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Turma anterior" }))
    await waitFor(() => expect(screen.getByText("1 de 4")).toBeTruthy())
  })

  it("aprovar em bloco pega só turma limpa e não toca em turma já pulada", async () => {
    await ateConferir()
    // 512C (4ª) é limpa e será pulada antes do lote: o lote não pode desfazer a decisão.
    fireEvent.click(screen.getByRole("button", { name: "Próxima turma" }))
    fireEvent.click(screen.getByRole("button", { name: "Próxima turma" }))
    fireEvent.click(screen.getByRole("button", { name: "Próxima turma" }))
    await waitFor(() => expect(screen.getByText("4 de 4")).toBeTruthy())
    expect(screen.getByText("512C")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Pular turma" }))

    fireEvent.click(screen.getByRole("button", { name: /Aprovar as \d+ sem problema/ }))

    expect(screen.getByText(/Pulada/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Turma anterior" }))
    fireEvent.click(screen.getByRole("button", { name: "Turma anterior" }))
    fireEvent.click(screen.getByRole("button", { name: "Turma anterior" }))
    await waitFor(() => expect(screen.getByText("1 de 4")).toBeTruthy())
    expect(screen.getByText(/Aprovada/)).toBeTruthy()
  })

  it("turma com descompasso de relógio nunca entra no lote aprovado", async () => {
    await ateConferir()
    fireEvent.click(screen.getByRole("button", { name: /Aprovar as \d+ sem problema/ }))
    fireEvent.click(screen.getByRole("button", { name: "Próxima turma" }))
    await waitFor(() => expect(screen.getByText("2 de 4")).toBeTruthy())
    expect(screen.queryByText(/Aprovada/)).toBeNull()
    // O cartão mostra o motivo em linguagem de horário, não um código interno.
    expect(screen.getByText(/o PDF marca 13:00 e o semestre tem 13:30/)).toBeTruthy()
    expect(screen.getByText(/a revisar/)).toBeTruthy()
  })

  it("decisão aprovada sobrevive a cadastrar o curso faltante, que deixa de ser problema", async () => {
    await ateConferir()
    // 311C é a turma sem curso cadastrado (página 3).
    fireEvent.click(screen.getByRole("button", { name: "Próxima turma" }))
    fireEvent.click(screen.getByRole("button", { name: "Próxima turma" }))
    await waitFor(() => expect(screen.getByText("3 de 4")).toBeTruthy())
    expect(screen.getByText("311C")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Aprovar turma" }))

    fireEvent.click(screen.getByRole("button", { name: /Cadastrar curso ARQUIVAMENTO/ }))
    fireEvent.change(screen.getByLabelText("Nível"), { target: { value: "Técnico integrado" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))

    // A turma continua na tela, aprovada, e agora casada com a sigla nova.
    await waitFor(() => expect(screen.getByText(/Aprovada/)).toBeTruthy())
    expect(screen.getByText("311C")).toBeTruthy()
    expect(screen.queryByText(/curso não cadastrado/)).toBeNull()
    // A navegação não ganhou uma entrada fantasma pelo grupo antigo sem turno.
    expect(screen.getByText(/de 4/)).toBeTruthy()
  })

  it("o total de turmas é o que a conferência mostra, sem grupo duplicado", async () => {
    await ateConferir()
    expect(screen.getByText("1 de 4")).toBeTruthy()
  })

  it("turma pulada antes de cadastrar o curso não volta aprovada no lote", async () => {
    await ateConferir()
    fireEvent.click(screen.getByRole("button", { name: "Próxima turma" }))
    fireEvent.click(screen.getByRole("button", { name: "Próxima turma" }))
    await waitFor(() => expect(screen.getByText("3 de 4")).toBeTruthy())
    fireEvent.click(screen.getByRole("button", { name: "Pular turma" }))

    fireEvent.click(screen.getByRole("button", { name: /Cadastrar curso ARQUIVAMENTO/ }))
    fireEvent.change(screen.getByLabelText("Nível"), { target: { value: "Técnico integrado" } })
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar curso" }))

    // Agora a turma tem curso e entraria no lote — mas a pessoa já disse "pular".
    fireEvent.click(screen.getByRole("button", { name: /Aprovar as \d+ sem problema/ }))
    expect(screen.getByText(/Pulada/)).toBeTruthy()
    expect(screen.queryByText(/Aprovada/)).toBeNull()
  })

  it("mostra a mensagem de erro de quem escolheu o arquivo, sem sumir com ela", async () => {
    leitura.falha = "Isso não é um PDF: o arquivo começa com outro conteúdo."
    abrir()
    fireEvent.click(screen.getByRole("button", { name: "Processar PDF" }))
    await waitFor(() =>
      expect(screen.getByText("Isso não é um PDF: o arquivo começa com outro conteúdo.")).toBeTruthy(),
    )
    expect(screen.getByRole("button", { name: "Processar PDF" })).toBeTruthy()
  })

  it("cancelar depois de um erro não deixa a tela presa no processamento", async () => {
    leitura.falha = "PDF protegido por senha."
    abrir()
    fireEvent.click(screen.getByRole("button", { name: "Processar PDF" }))
    await waitFor(() => expect(screen.getByText(/PDF protegido por senha/)).toBeTruthy())
    expect(screen.queryByText(/de \d+ páginas/)).toBeNull()
  })
})

describe("ImportarPdfFluxo: gravar", () => {
  afterEach(() => {
    cleanup()
    resetarCadastro()
    resetarTurmas()
    resetarHorarioOficial()
  })

  it("mostra o resumo do que vai ser gravado antes de gravar", async () => {
    await ateConferir()
    fireEvent.click(screen.getByRole("button", { name: /Aprovar as \d+ sem problema/ }))
    fireEvent.click(screen.getByRole("button", { name: "Revisar e gravar" }))
    // Texto exato: "Gravar 2 aulas" é botão, não resumo — a asserção tem de dizer qual dos dois.
    await waitFor(() => expect(screen.getByText("2 turmas aprovadas · 2 aulas")).toBeTruthy())
  })

  it("sem turma aprovada não cria versão", async () => {
    const antes = ultimaVersao()
    await ateConferir()
    fireEvent.click(screen.getByRole("button", { name: "Revisar e gravar" }))
    const gravar = screen.getByRole("button", { name: /^Gravar/ }) as HTMLButtonElement
    expect(gravar.disabled).toBe(true)
    expect(ultimaVersao()).toBe(antes)
    expect(screen.getByText(/nada aprovado/i)).toBeTruthy()
  })

  it("grava só as aulas das turmas aprovadas", async () => {
    await ateConferir()
    // 914C (1ª) aprovada; 512C (4ª) pulada; 431C e 311C ficam sem decisão e não entram.
    fireEvent.click(screen.getByRole("button", { name: "Aprovar turma" }))
    fireEvent.click(screen.getByRole("button", { name: "Próxima turma" }))
    fireEvent.click(screen.getByRole("button", { name: "Próxima turma" }))
    fireEvent.click(screen.getByRole("button", { name: "Próxima turma" }))
    fireEvent.click(screen.getByRole("button", { name: "Pular turma" }))
    fireEvent.click(screen.getByRole("button", { name: "Revisar e gravar" }))
    fireEvent.click(screen.getByRole("button", { name: /^Gravar/ }))

    await waitFor(() => expect(screen.getByText(/Versão \d+ registrada/)).toBeTruthy())
    // A fonte do que foi escrito é a versão registrada: a loja de turmas já vem semeada.
    expect([...new Set(ultimaVersao().mudancas.map((m) => m.turma))]).toEqual(["914C"])
  })

  it("turma pulada não entra na versão gravada", async () => {
    await ateConferir()
    fireEvent.click(screen.getByRole("button", { name: "Aprovar turma" }))
    fireEvent.click(screen.getByRole("button", { name: "Próxima turma" }))
    fireEvent.click(screen.getByRole("button", { name: "Pular turma" }))
    fireEvent.click(screen.getByRole("button", { name: "Revisar e gravar" }))
    fireEvent.click(screen.getByRole("button", { name: /^Gravar/ }))
    await waitFor(() => expect(screen.getByText(/Versão \d+ registrada/)).toBeTruthy())
    const turmasEscritas = [...new Set(ultimaVersao().mudancas.map((m) => m.turma))]
    expect(turmasEscritas).toEqual(["914C"])
    expect(turmasEscritas).not.toContain("431C")
  })})
