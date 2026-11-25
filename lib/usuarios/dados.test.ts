import { SemPermissao } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const servicos = vi.hoisted(() => ({ listarUsuarios: vi.fn(), listarPapeis: vi.fn() }))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({ eu: 1 })) }))
const sessao = vi.hoisted(() => ({ permissoes: { administracao: "consultar_e_alterar" } as Record<string, string> }))
vi.mock("@/lib/session", () => ({ permissoesAtuais: vi.fn(async () => sessao.permissoes) }))

import { lerUsuariosEPapeis } from "./dados"

beforeEach(() => {
  vi.clearAllMocks()
  servicos.listarUsuarios.mockResolvedValue({ itens: [{ id: 4, nome: "Bia" }] })
  servicos.listarPapeis.mockResolvedValue({ itens: [{ id: 1, nome: "Administrador" }] })
})

describe("lerUsuariosEPapeis", () => {
  it("lê os usuários e os papéis, e se quem entrou pode alterar a Administração", async () => {
    sessao.permissoes = { administracao: "consultar_e_alterar" }
    expect(await lerUsuariosEPapeis()).toEqual({ usuarios: [{ id: 4, nome: "Bia" }], papeis: [{ id: 1, nome: "Administrador" }], podeEditar: true })
  })

  it("quem só consulta vê sem editar", async () => {
    sessao.permissoes = { administracao: "consultar" }
    expect((await lerUsuariosEPapeis())?.podeEditar).toBe(false)
  })

  it("sem acesso à Administração, não há o que mostrar", async () => {
    sessao.permissoes = { administracao: "sem_acesso" }
    servicos.listarUsuarios.mockRejectedValue(new SemPermissao("administracao", "consultar"))
    expect(await lerUsuariosEPapeis()).toBeNull()
    expect(servicos.listarUsuarios).not.toHaveBeenCalled()
  })
})
