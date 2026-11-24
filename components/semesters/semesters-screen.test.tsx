import type { semestres } from "@aloca/contracts"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const replace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/preparacao/semestres",
}))

import { TooltipProvider } from "@/components/ui/tooltip"

import { SemestersScreen } from "./semesters-screen"

afterEach(() => {
  cleanup()
  replace.mockClear()
})

const semestre = (extra: Partial<semestres.SemestreDaLista>): semestres.SemestreDaLista => ({
  id: 1,
  codigo: "2026.1",
  inicio: "2026-02-09",
  fim: "2026-07-10",
  situacao: "de_trabalho",
  anoLetivo: null,
  herancaAplicadaEm: null,
  motivoParaNaoExcluir: "O semestre de trabalho não pode ser excluído.",
  ...extra,
})

const ok = <T,>(dados: T) => ({ ok: true as const, dados })

const acoesFalsas = () => ({
  incluir: vi.fn(async () => ok(semestre({ id: 2, codigo: "2026.2" }))),
  alterar: vi.fn(async () => ok(semestre({}))),
  excluir: vi.fn(async () => ok(undefined)),
  formarAnoLetivo: vi.fn(async () => ok(semestre({}))),
  desfazerAnoLetivo: vi.fn(async () => ok(semestre({}))),
  tornarDeTrabalho: vi.fn(async () => ok(semestre({ id: 2, situacao: "de_trabalho" }))),
  reabrir: vi.fn(async () => ok(semestre({ id: 1, situacao: "de_trabalho" }))),
  marcarDia: vi.fn(async () => ok({ id: 9, semestreId: 1, data: "2026-04-21", motivo: "Tiradentes" })),
  desmarcarDia: vi.fn(async () => ok(undefined)),
  previaDaHeranca: vi.fn(async () =>
    ok({
      origem: { id: 1, codigo: "2026.1" },
      destino: { id: 2, codigo: "2026.2" },
      registros: [
        { chave: "uso_fixo:1", grupo: "usos_fixos" as const, descricao: "BPRI-1-21 · Manhã · Reunião", motivo: null, aviso: null },
        { chave: "sala:7", grupo: "salas_de_referencia" as const, descricao: "912C · BPRI-1-03", motivo: null, aviso: "A sala tem 30 cadeiras e a turma, 35 alunos." },
        { chave: "uso_fixo:2", grupo: "usos_fixos" as const, descricao: "BINF-1-02 · Tarde · Monitoria", motivo: "A sala foi desativada.", aviso: null },
      ],
    }),
  ),
  herdar: vi.fn(async () => ok({ gravados: { salas_de_referencia: 1, usos_fixos: 1, destinacoes: 0, vistorias: 0 }, recusas: [] })),
})

type Props = React.ComponentProps<typeof SemestersScreen>

function desenhar(props: Partial<Props> = {}) {
  const acoes = acoesFalsas()
  render(
    <TooltipProvider>
    <SemestersScreen
      semestres={[semestre({})]}
      dias={[{ id: 5, semestreId: 1, data: "2026-04-21", motivo: "Tiradentes" }]}
      diasDe={1}
      hoje="2026-04-10"
      acoes={acoes}
      {...props}
    />
    </TooltipProvider>,
  )
  return acoes
}

const linha = (codigo: string) => screen.getAllByRole("row").find((r) => within(r).queryByText(codigo)) as HTMLElement

describe("SemestersScreen", () => {
  it("lista os semestres do banco com as datas, o ano letivo e a situação", () => {
    desenhar({ semestres: [semestre({ anoLetivo: { id: 1, nome: "2026.1/2026.2", outroSemestreId: 2 } }), semestre({ id: 2, codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18", situacao: "em_preparacao", motivoParaNaoExcluir: null })] })
    const primeiro = linha("2026.1")
    expect(within(primeiro).getByText("09/02/2026")).toBeTruthy()
    expect(within(primeiro).getByText("2026.1/2026.2")).toBeTruthy()
    expect(within(primeiro).getByText("Semestre de trabalho")).toBeTruthy()
    expect(within(linha("2026.2")).getByText("Em preparação")).toBeTruthy()
  })

  it("quando o semestre de trabalho já terminou, avisa e diz o que fazer", () => {
    desenhar({ hoje: "2026-11-24" })
    expect(screen.getByText("O semestre de trabalho 2026.1 terminou em 10/07/2026.")).toBeTruthy()
  })

  it("sem semestre de trabalho, avisa", () => {
    desenhar({ semestres: [semestre({ situacao: "em_preparacao" })] })
    expect(screen.getByText("Nenhum semestre é o de trabalho.")).toBeTruthy()
  })

  it("Criar semestre manda o código, as datas e o par do ano letivo", async () => {
    const acoes = desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Criar semestre" }))
    fireEvent.change(screen.getByLabelText("Semestre"), { target: { value: "2026.2" } })
    fireEvent.change(screen.getByLabelText("Início"), { target: { value: "2026-08-03" } })
    fireEvent.change(screen.getByLabelText("Término"), { target: { value: "2026-12-18" } })
    fireEvent.change(screen.getByLabelText("Ano letivo do técnico com"), { target: { value: "1" } })
    fireEvent.click(screen.getByRole("button", { name: "Criar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(acoes.incluir).toHaveBeenCalledWith({ codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18", parId: 1 })
  })

  it("a recusa ao criar fica no diálogo", async () => {
    const acoes = desenhar()
    acoes.incluir.mockResolvedValueOnce({ ok: false, motivo: "Este semestre já está cadastrado." } as never)
    fireEvent.click(screen.getByRole("button", { name: "Criar semestre" }))
    fireEvent.change(screen.getByLabelText("Semestre"), { target: { value: "2026.1" } })
    fireEvent.change(screen.getByLabelText("Início"), { target: { value: "2026-02-09" } })
    fireEvent.change(screen.getByLabelText("Término"), { target: { value: "2026-07-10" } })
    fireEvent.click(screen.getByRole("button", { name: "Criar" }))
    expect(await screen.findByText("Este semestre já está cadastrado.")).toBeTruthy()
  })

  it("o semestre em preparação pode virar o de trabalho, com confirmação", async () => {
    const acoes = desenhar({ semestres: [semestre({}), semestre({ id: 2, codigo: "2026.2", situacao: "em_preparacao", motivoParaNaoExcluir: null })] })
    expect(within(linha("2026.1")).queryByRole("button", { name: "Tornar de trabalho" })).toBeNull()
    fireEvent.click(within(linha("2026.2")).getByRole("button", { name: "Tornar de trabalho" }))
    expect(screen.getByText(/O 2026.1 será encerrado/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Tornar 2026.2 o de trabalho" }))
    await waitFor(() => expect(acoes.tornarDeTrabalho).toHaveBeenCalledWith(2))
  })

  it("o semestre encerrado pode ser reaberto, com a confirmação dizendo o que acontece com o de trabalho", async () => {
    const acoes = desenhar({
      semestres: [
        semestre({ id: 2, codigo: "2026.2", situacao: "de_trabalho" }),
        semestre({ id: 1, situacao: "encerrado", motivoParaNaoExcluir: "O semestre encerrado fica no histórico." }),
      ],
    })
    expect(within(linha("2026.2")).queryByRole("button", { name: "Reabrir" })).toBeNull()
    fireEvent.click(within(linha("2026.1")).getByRole("button", { name: "Reabrir" }))
    expect(screen.getByText("O 2026.1 volta a ser o semestre de trabalho, e o 2026.2 volta a ficar em preparação. Nada do que os dois têm é apagado.")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Reabrir 2026.1" }))
    await waitFor(() => expect(acoes.reabrir).toHaveBeenCalledWith(1))
  })

  it("Excluir fica desligado com o motivo do serviço", () => {
    desenhar()
    const botao = within(linha("2026.1")).getByRole("button", { name: "Excluir" }) as HTMLButtonElement
    expect(botao.disabled).toBe(true)
    expect(botao.title).toBe("O semestre de trabalho não pode ser excluído.")
  })

  it("define e desfaz o ano letivo do técnico", async () => {
    const acoes = desenhar({ semestres: [semestre({}), semestre({ id: 2, codigo: "2026.2", situacao: "em_preparacao", motivoParaNaoExcluir: null })] })
    fireEvent.click(within(linha("2026.2")).getByRole("button", { name: "Definir ano letivo" }))
    fireEvent.change(screen.getByLabelText("Outro semestre do ano letivo"), { target: { value: "1" } })
    fireEvent.click(screen.getByRole("button", { name: "Definir" }))
    await waitFor(() => expect(acoes.formarAnoLetivo).toHaveBeenCalledWith({ semestreId: 2, outroSemestreId: 1 }))
  })

  it("Preparar mostra o que o semestre anterior deixa herdar e grava os escolhidos, com os avisos vistos", async () => {
    const acoes = desenhar({ semestres: [semestre({}), semestre({ id: 2, codigo: "2026.2", situacao: "em_preparacao", motivoParaNaoExcluir: null })] })
    fireEvent.click(within(linha("2026.2")).getByRole("button", { name: "Preparar" }))
    expect(await screen.findByText("BPRI-1-21 · Manhã · Reunião")).toBeTruthy()
    expect(acoes.previaDaHeranca).toHaveBeenCalledWith(2)
    // O que pode entrar sem aviso já vem marcado; o com aviso pede a escolha; o recusado não se escolhe.
    expect((screen.getByRole("checkbox", { name: "BPRI-1-21 · Manhã · Reunião" }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole("checkbox", { name: "912C · BPRI-1-03" }) as HTMLInputElement).checked).toBe(false)
    expect((screen.getByRole("checkbox", { name: "BINF-1-02 · Tarde · Monitoria" }) as HTMLInputElement).disabled).toBe(true)
    expect(screen.getByText("A sala foi desativada.")).toBeTruthy()
    fireEvent.click(screen.getByRole("checkbox", { name: "912C · BPRI-1-03" }))
    fireEvent.click(screen.getByRole("button", { name: "Herdar 2 registros" }))
    await waitFor(() =>
      expect(acoes.herdar).toHaveBeenCalledWith({
        semestreId: 2,
        escolhidos: ["uso_fixo:1", "sala:7"],
        avisosVistos: { "sala:7": "A sala tem 30 cadeiras e a turma, 35 alunos." },
      }),
    )
    expect(await screen.findByText("2 registros herdados de 2026.1.")).toBeTruthy()
  })

  it("lista os dias sem aula do semestre mostrado, marca e desmarca", async () => {
    const acoes = desenhar()
    expect(screen.getByText("Tiradentes")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Desmarcar" }))
    await waitFor(() => expect(acoes.desmarcarDia).toHaveBeenCalledWith(5))
    fireEvent.click(screen.getByRole("button", { name: "Marcar dia sem aula" }))
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-05-01" } })
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "Dia do Trabalho" } })
    fireEvent.click(screen.getByRole("button", { name: "Marcar" }))
    await waitFor(() => expect(acoes.marcarDia).toHaveBeenCalledWith({ data: "2026-05-01", motivo: "Dia do Trabalho" }))
  })

  it("escolher outro semestre para os dias vai para a URL", () => {
    desenhar({ semestres: [semestre({}), semestre({ id: 2, codigo: "2026.2", situacao: "em_preparacao", motivoParaNaoExcluir: null })] })
    fireEvent.change(screen.getByLabelText("Dias sem aula de"), { target: { value: "2" } })
    expect(replace).toHaveBeenCalledWith("/preparacao/semestres?semestre=2", { scroll: false })
  })
})
