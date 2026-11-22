import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ExtracaoCancelada } from "@/lib/horario-oficial/extrator"
import { resetarTurmas } from "../classes/store"
import { cursosAtuais, resetarCadastro } from "../registry/registry-store"
import { resetarHorarioOficial, ultimaVersao } from "./schedule-store"
import { ImportarPdfFluxo } from "./importar-pdf-fluxo"

const celula = (
  dia: string,
  turno: "Manhã" | "Tarde" = "Manhã",
  ordem = 1,
  inicio = "07:00",
  ambigua = false,
) => ({
  dia,
  faixas: [{ ordem, turno, inicio, fim: "07:50" }],
  disciplina: "MATEMÁTICA",
  docentes: ["INGRID SAMPAIO"],
  laboratorio: null,
  linhasOriginais: ["MATEMÁTICA", "INGRID SAMPAIO"],
  revisar: ambigua,
  bbox: [0, 0, 10, 10] as [number, number, number, number],
})

const pagina = (n: number, titulo: string, blocos: ReturnType<typeof celula>[] = []) => ({
  pagina: n,
  titulo,
  blocos,
  pendencias: [],
})

// Com o cadastro semeado (DS, EDI, ELE, QUI, ECV, TUR, LET) isto dá: turma limpa, turma com
// relógio diferente, turma de curso faltando COM grade, turma de curso faltando SEM grade, e uma
// turma com célula ambígua.
const PAGINAS = [
  pagina(1, "QUÍMICA-914C", [celula("Segunda")]),
  pagina(2, "EDIFICAÇÕES-431C", [celula("Terça", "Tarde", 1, "13:00")]),
  pagina(3, "MECÂNICA-311C", [celula("Quarta")]),
  pagina(4, "ARTESANATO-700C"),
  pagina(5, "LETRAS-512C", [celula("Quinta", "Manhã", 1, "07:00", true)]),
  // O PDF real escreve ELETROTÉNICA sem o T: não casa exato, mas é a Eletrotécnica semeada.
  pagina(6, "ELETROTÉNICA-441C", [celula("Sexta")]),
]

const leitura = vi.hoisted(() => ({
  chamadas: 0,
  abortado: false,
  lento: false,
  falha: null as string | null,
}))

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
    return {
      totalPaginas: PAGINAS.length,
      paginas: PAGINAS,
      arquivo: { nome: "HORARIO_2026.pdf", bytes: 1000, sha256: "a".repeat(64) },
    }
  },
}))

const pdf = new File(["x"], "HORARIO_2026.pdf", { type: "application/pdf" })

function abrir() {
  render(<ImportarPdfFluxo arquivo={pdf} onDescartar={vi.fn()} />)
}

async function ateOPiano() {
  abrir()
  fireEvent.click(screen.getByRole("button", { name: "Processar PDF" }))
  await waitFor(() => expect(screen.getByRole("button", { name: /^Importar tudo/ })).toBeTruthy())
}

const botao = (nome: string | RegExp) => screen.getByRole("button", { name: nome })

describe("ImportarPdfFluxo: ler", () => {
  afterEach(() => {
    cleanup()
    resetarCadastro()
    resetarTurmas()
    resetarHorarioOficial()
    Object.assign(leitura, { chamadas: 0, abortado: false, lento: false, falha: null })
  })

  it("não lê nada antes de a pessoa apertar Processar PDF", () => {
    abrir()
    expect(leitura.chamadas).toBe(0)
    fireEvent.click(botao("Processar PDF"))
    expect(leitura.chamadas).toBe(1)
  })

  it("mostra lidas sobre total enquanto lê", async () => {
    leitura.lento = true
    abrir()
    fireEvent.click(botao("Processar PDF"))
    await waitFor(() => expect(screen.getByText("2 de 6 páginas")).toBeTruthy())
  })

  it("cancelar interrompe a leitura e devolve para o arquivo", async () => {
    leitura.lento = true
    abrir()
    fireEvent.click(botao("Processar PDF"))
    await waitFor(() => expect(screen.getByText("2 de 6 páginas")).toBeTruthy())
    fireEvent.click(botao("Cancelar leitura"))
    await waitFor(() => expect(botao("Processar PDF")).toBeTruthy())
    expect(leitura.abortado).toBe(true)
  })

  it("mostra a mensagem de erro de quem escolheu o arquivo, sem sumir com ela", async () => {
    leitura.falha = "PDF protegido por senha."
    abrir()
    fireEvent.click(botao("Processar PDF"))
    await waitFor(() => expect(screen.getByText(/PDF protegido por senha/)).toBeTruthy())
    expect(botao("Processar PDF")).toBeTruthy()
  })
})

describe("ImportarPdfFluxo: plano de importação", () => {
  afterEach(() => {
    cleanup()
    resetarCadastro()
    resetarTurmas()
    resetarHorarioOficial()
    Object.assign(leitura, { chamadas: 0, abortado: false, lento: false, falha: null })
  })

  it("diz o que entra e oferece o curso faltando com sigla sugerida, já marcada", async () => {
    await ateOPiano()
    expect(screen.getByText(/turmas com curso cadastrado/)).toBeTruthy()
    expect(screen.getByRole("checkbox", { name: "cadastrar MECÂNICA" })).toBeTruthy()
    expect((screen.getByRole("checkbox", { name: "cadastrar MECÂNICA" }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText("sigla de MECÂNICA") as HTMLInputElement).value).toBe("MECANICA")
  })

  it("turma anunciada sem nenhuma aula não vira oferta de cadastro", async () => {
    await ateOPiano()
    expect(screen.queryByRole("checkbox", { name: "cadastrar ARTESANATO" })).toBeNull()
    expect(screen.getByText(/1 turma anunciada sem nenhuma aula/)).toBeTruthy()
  })

  it("importar tudo cria os cursos marcados e grava tudo que ficou com curso", async () => {
    await ateOPiano()
    fireEvent.click(botao(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText(/Versão \d+ registrada/)).toBeTruthy())
    expect(cursosAtuais().some((c) => c.sigla === "MECANICA")).toBe(true)
    // 914C, 431C, 512C já tinham curso; 311C ganhou o curso agora. 700C não tem grade.
    expect([...new Set(ultimaVersao().mudancas.map((m) => m.turma))].sort()).toEqual([
      "311C",
      "431C",
      "441C",
      "512C",
      "914C",
    ])
  })

  it("desmarcar um curso deixa as turmas dele fora da escrita, sem criar o curso", async () => {
    await ateOPiano()
    fireEvent.click(screen.getByRole("checkbox", { name: "cadastrar MECÂNICA" }))
    fireEvent.click(botao(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText(/Versão \d+ registrada/)).toBeTruthy())
    expect(cursosAtuais().some((c) => c.sigla === "MECANICA")).toBe(false)
    expect(ultimaVersao().mudancas.map((m) => m.turma)).not.toContain("311C")
  })

  it("oferece o curso que já existe no cadastro, escrito de outro jeito no PDF", async () => {
    await ateOPiano()
    expect(screen.getByText(/parece ser/)).toBeTruthy()
    expect(screen.getByRole("button", { name: "usar ELE" })).toBeTruthy()
  })

  it("vincular em vez de criar escreve a turma no curso existente e não cria sigla nova", async () => {
    await ateOPiano()
    fireEvent.click(screen.getByRole("button", { name: "usar ELE" }))
    fireEvent.click(botao(/^Importar tudo/))
    await waitFor(() => expect(screen.getByText(/Versão \d+ registrada/)).toBeTruthy())
    expect(cursosAtuais().some((c) => c.sigla === "ELETROTE")).toBe(false)
    expect(ultimaVersao().mudancas.map((m) => m.turma)).toContain("441C")
    expect(cursosAtuais().find((c) => c.sigla === "ELE")).toBeTruthy()
  })

  it("relatório lista como pendência só a célula ambígua, não o desacordo de relógio", async () => {
    await ateOPiano()
    fireEvent.click(botao(/^Importar tudo/))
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
    resetarHorarioOficial()
    Object.assign(leitura, { chamadas: 0, abortado: false, lento: false, falha: null })
  })

  async function ateAsTurmas() {
    await ateOPiano()
    fireEvent.click(botao("Revisar turma por turma"))
    await waitFor(() => expect(screen.getByText("1 de 6")).toBeTruthy())
  }

  it("grava só as turmas aprovadas e nenhuma outra", async () => {
    await ateAsTurmas()
    fireEvent.click(botao("Aprovar turma"))
    fireEvent.click(botao("Gravar só as aprovadas"))
    await waitFor(() => expect(screen.getByText(/Versão \d+ registrada/)).toBeTruthy())
    expect([...new Set(ultimaVersao().mudancas.map((m) => m.turma))]).toEqual(["914C"])
  })

  it("turma pulada não volta aprovada no lote", async () => {
    await ateAsTurmas()
    fireEvent.click(botao("Pular turma"))
    fireEvent.click(botao(/Aprovar as \d+ sem problema/))
    expect(screen.getByText(/Pulada/)).toBeTruthy()
    expect(screen.queryByText(/Aprovada/)).toBeNull()
  })

  it("navegação troca de turma e o contador acompanha", async () => {
    await ateAsTurmas()
    fireEvent.click(botao("Próxima turma"))
    await waitFor(() => expect(screen.getByText("2 de 6")).toBeTruthy())
    expect(screen.getByText("431C")).toBeTruthy()
  })
})
