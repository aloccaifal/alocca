import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({
  incluirCurso: vi.fn(),
  alterarCurso: vi.fn(),
  desativarCurso: vi.fn(),
  reativarCurso: vi.fn(),
  salvarFaixas: vi.fn(),
  incluirDisciplinaForaDaSala: vi.fn(),
  removerDisciplinaForaDaSala: vi.fn(),
  incluirItemVistoria: vi.fn(),
  renomearItemVistoria: vi.fn(),
  tirarItemDoFormulario: vi.fn(),
  devolverItemAoFormulario: vi.fn(),
  previaDaImportacao: vi.fn(),
  importar: vi.fn(),
}))
const refresh = vi.hoisted(() => vi.fn())

vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({})) }))
vi.mock("next/cache", () => ({ refresh }))

import * as acoes from "./actions"

beforeEach(() => {
  vi.clearAllMocks()
  for (const f of Object.values(servicos)) f.mockResolvedValue({ ok: 1 })
})

describe("ações dos cadastros", () => {
  it.each([
    ["incluirCursoAction", "incluirCurso", { sigla: "DS", nome: "Desenvolvimento de Sistemas", nivel: "tecnico_integrado" }, { sigla: "DS", nome: "Desenvolvimento de Sistemas", nivel: "tecnico_integrado" }],
    ["alterarCursoAction", "alterarCurso", { id: 3, nome: "DS", nivel: "subsequente", blocoReferenciaId: 1 }, { id: 3, nome: "DS", nivel: "subsequente", blocoReferenciaId: 1 }],
    ["desativarCursoAction", "desativarCurso", 3, { id: 3 }],
    ["reativarCursoAction", "reativarCurso", 3, { id: 3 }],
    ["salvarFaixasAction", "salvarFaixas", { semestreId: 2, turnoId: 1, faixas: [{ inicio: "07:00", fim: "07:50" }] }, { semestreId: 2, turnoId: 1, faixas: [{ inicio: "07:00", fim: "07:50" }] }],
    ["incluirDisciplinaForaAction", "incluirDisciplinaForaDaSala", "Educação Física", { nome: "Educação Física" }],
    ["removerDisciplinaForaAction", "removerDisciplinaForaDaSala", 4, { id: 4 }],
    ["incluirItemVistoriaAction", "incluirItemVistoria", "Projetor", { nome: "Projetor" }],
    ["renomearItemVistoriaAction", "renomearItemVistoria", { id: 5, nome: "Datashow" }, { id: 5, nome: "Datashow" }],
    ["tirarItemDoFormularioAction", "tirarItemDoFormulario", 5, { id: 5 }],
    ["devolverItemAoFormularioAction", "devolverItemAoFormulario", 5, { id: 5 }],
  ] as const)("%s leva o pedido a %s e atualiza a tela", async (acao, servico, pedido, esperado) => {
    expect(await (acoes[acao] as (p: unknown) => Promise<unknown>)(pedido)).toEqual({ ok: true, dados: { ok: 1 } })
    expect(servicos[servico]).toHaveBeenCalledWith({}, esperado)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("a prévia da planilha lê o arquivo do formulário e não atualiza a tela", async () => {
    const dados = new FormData()
    const arquivo = new File(["sigla,nome"], "cursos.csv")
    dados.set("cadastro", "cursos")
    dados.set("arquivo", arquivo)
    expect(await acoes.previaDaImportacaoAction(dados)).toEqual({ ok: true, dados: { ok: 1 } })
    expect(servicos.previaDaImportacao).toHaveBeenCalledWith({}, { cadastro: "cursos", arquivo: expect.any(File) })
    expect(refresh).not.toHaveBeenCalled()
  })

  it("importar manda a assinatura da prévia e as linhas confirmadas, com o semestre quando há", async () => {
    const dados = new FormData()
    dados.set("cadastro", "dias-sem-aula")
    dados.set("semestreId", "2")
    dados.set("arquivo", new File(["x"], "dias.xlsx"))
    dados.set("assinatura", "a".repeat(64))
    dados.append("linha", "2")
    dados.append("linha", "4")
    await acoes.importarAction(dados)
    expect(servicos.importar).toHaveBeenCalledWith({}, { cadastro: "dias-sem-aula", semestreId: 2, arquivo: expect.any(File), assinatura: "a".repeat(64), linhas: [2, 4] })
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})
