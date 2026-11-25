import { SemPermissao } from "@aloca/services"
import { beforeEach, describe, expect, it, vi } from "vitest"

const servicos = vi.hoisted(() => ({ planilhaModelo: vi.fn() }))
vi.mock("@aloca/services", async (original) => ({ ...(await original<typeof import("@aloca/services")>()), ...servicos }))
vi.mock("@/lib/server/contexto", () => ({ contextoDoUsuario: vi.fn(async () => ({ eu: 1 })) }))

import { GET } from "./route"

const pedido = (url: string) => new Request(`http://aloca.test${url}`)
const params = (cadastro: string) => ({ params: Promise.resolve({ cadastro }) })

beforeEach(() => vi.clearAllMocks())

describe("GET /api/planilhas-modelo/[cadastro]", () => {
  it("devolve a planilha modelo do cadastro para baixar, com o nome do arquivo", async () => {
    servicos.planilhaModelo.mockResolvedValue({ nome: "modelo_cursos.xlsx", tipo: "application/x-test", conteudo: Buffer.from("xlsx") })
    const r = await GET(pedido("/api/planilhas-modelo/cursos"), params("cursos"))
    expect(servicos.planilhaModelo).toHaveBeenCalledWith({ eu: 1 }, { cadastro: "cursos" })
    expect(r.status).toBe(200)
    expect(r.headers.get("content-type")).toBe("application/x-test")
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="modelo_cursos.xlsx"')
    expect(Buffer.from(await r.arrayBuffer()).toString()).toBe("xlsx")
  })

  it("leva o semestre da URL para os cadastros do semestre", async () => {
    servicos.planilhaModelo.mockResolvedValue({ nome: "m.xlsx", tipo: "x", conteudo: Buffer.from("") })
    await GET(pedido("/api/planilhas-modelo/dias-sem-aula?semestre=2"), params("dias-sem-aula"))
    expect(servicos.planilhaModelo).toHaveBeenCalledWith({ eu: 1 }, { cadastro: "dias-sem-aula", semestreId: 2 })
  })

  it("a recusa do serviço vira o status e o motivo em texto", async () => {
    servicos.planilhaModelo.mockRejectedValue(new SemPermissao("cadastros", "consultar"))
    const r = await GET(pedido("/api/planilhas-modelo/cursos"), params("cursos"))
    expect(r.status).toBe(403)
    expect(await r.text()).toMatch(/permissão/)
  })
})
