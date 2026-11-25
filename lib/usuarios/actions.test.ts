import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({
  incluirUsuario: vi.fn(),
  alterarUsuario: vi.fn(),
  desativarUsuario: vi.fn(),
  reativarUsuario: vi.fn(),
  redefinirSenha: vi.fn(),
  incluirPapel: vi.fn(),
  alterarPapel: vi.fn(),
  excluirPapel: vi.fn(),
  definirPermissao: vi.fn(),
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

describe("ações de usuários e papéis", () => {
  it.each([
    ["incluirUsuarioAction", "incluirUsuario", { nome: "Bia", login: "bia.souza", email: "bia@ifal.edu.br", papelIds: [1] }, { nome: "Bia", login: "bia.souza", email: "bia@ifal.edu.br", papelIds: [1] }],
    ["alterarUsuarioAction", "alterarUsuario", { id: 4, nome: "Bia", email: "bia@ifal.edu.br", papelIds: [1, 2] }, { id: 4, nome: "Bia", email: "bia@ifal.edu.br", papelIds: [1, 2] }],
    ["desativarUsuarioAction", "desativarUsuario", 4, { id: 4 }],
    ["reativarUsuarioAction", "reativarUsuario", 4, { id: 4 }],
    ["redefinirSenhaAction", "redefinirSenha", 4, { id: 4 }],
    ["incluirPapelAction", "incluirPapel", { nome: "Reservas", base: { tipo: "consultar" } }, { nome: "Reservas", base: { tipo: "consultar" } }],
    ["alterarPapelAction", "alterarPapel", { id: 2, nome: "Reservas", descricao: "D.A.A" }, { id: 2, nome: "Reservas", descricao: "D.A.A" }],
    ["excluirPapelAction", "excluirPapel", 2, { id: 2 }],
    ["definirPermissaoAction", "definirPermissao", { papelId: 2, area: "cadastros", nivel: "consultar" }, { papelId: 2, area: "cadastros", nivel: "consultar" }],
  ] as const)("%s leva o pedido a %s e atualiza a tela", async (acao, servico, pedido, esperado) => {
    expect(await (acoes[acao] as (p: unknown) => Promise<unknown>)(pedido)).toEqual({ ok: true, dados: { ok: 1 } })
    expect(servicos[servico]).toHaveBeenCalledWith({}, esperado)
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})
