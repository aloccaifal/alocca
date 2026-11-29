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
  importacao: { previa: vi.fn(), importar: vi.fn() },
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

  it("com dois semestres em preparação, sugere preparar o seguinte ao de trabalho, não o mais novo", () => {
    desenhar({
      hoje: "2026-11-24",
      semestres: [
        semestre({ id: 3, codigo: "2027.1", inicio: "2027-03-01", fim: "2027-07-10", situacao: "em_preparacao", motivoParaNaoExcluir: null }),
        semestre({ id: 2, codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18", situacao: "em_preparacao", motivoParaNaoExcluir: null }),
        semestre({}),
      ],
    })
    expect(screen.getByText("Prepare o 2026.2 com o que vem do 2026.1 e torne-o o de trabalho.")).toBeTruthy()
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

  it("Preparar leva à página de preparação do semestre, como no protótipo", () => {
    desenhar({ semestres: [semestre({}), semestre({ id: 2, codigo: "2026.2", situacao: "em_preparacao", motivoParaNaoExcluir: null })] })
    expect(within(linha("2026.2")).getByRole("link", { name: "Preparar" }).getAttribute("href")).toBe("/preparacao/semestres/2026.2/preparar")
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

  it("Importar dias sem aula abre a importação do serviço para o semestre mostrado", () => {
    desenhar()
    fireEvent.click(screen.getByRole("button", { name: "Importar dias sem aula" }))
    expect(screen.getByRole("link", { name: "Baixar planilha modelo" }).getAttribute("href")).toBe("/api/planilhas-modelo/dias-sem-aula?semestre=1")
  })

  it("escolher outro semestre para os dias vai para a URL", () => {
    desenhar({ semestres: [semestre({}), semestre({ id: 2, codigo: "2026.2", situacao: "em_preparacao", motivoParaNaoExcluir: null })] })
    fireEvent.change(screen.getByLabelText("Dias sem aula de"), { target: { value: "2" } })
    expect(replace).toHaveBeenCalledWith("/preparacao/semestres?semestre=2", { scroll: false })
  })
})
