import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { baixarDocumento, nomeDoAnexo } from "./download"

describe("nomeDoAnexo", () => {
  it("prefere o nome codificado, com acento", () => {
    expect(nomeDoAnexo(`attachment; filename="formulario_vistoria_bloco_de_quimica.pdf"; filename*=UTF-8''formul%C3%A1rio.pdf`, "x.pdf")).toBe("formulário.pdf")
  })

  it("sem o codificado, usa o simples; sem cabeçalho, o padrão", () => {
    expect(nomeDoAnexo(`attachment; filename="mapa_salas_2027.1.pdf"`, "x.pdf")).toBe("mapa_salas_2027.1.pdf")
    expect(nomeDoAnexo(null, "x.pdf")).toBe("x.pdf")
  })
})

describe("baixarDocumento", () => {
  const clique = vi.fn()
  beforeEach(() => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(clique)
    URL.createObjectURL = vi.fn(() => "blob:x")
    URL.revokeObjectURL = vi.fn()
  })
  afterEach(() => {
    vi.restoreAllMocks()
    clique.mockReset()
  })

  const resposta = (corpo: BodyInit, init: ResponseInit = {}) => vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(corpo, init))

  it("baixa o arquivo com o nome do servidor", async () => {
    resposta("pdf", { headers: { "content-disposition": `attachment; filename="placa.pdf"` } })
    expect(await baixarDocumento("/api/documentos/placas?sala=1", "x.pdf")).toBeNull()
    expect(clique).toHaveBeenCalledTimes(1)
  })

  it("a recusa do servidor volta como motivo, sem baixar", async () => {
    resposta("O gerador de PDF não respondeu.", { status: 503 })
    expect(await baixarDocumento("/api/documentos/mapa", "x.pdf")).toBe("O gerador de PDF não respondeu.")
    expect(clique).not.toHaveBeenCalled()
  })

  it("cancelado enquanto o arquivo vinha, não baixa", async () => {
    resposta("pdf")
    expect(await baixarDocumento("/api/documentos/mapa", "x.pdf", () => false)).toBeNull()
    expect(clique).not.toHaveBeenCalled()
  })

  it("a conexão que cai ao ler o corpo vira motivo, e o diálogo sai de Gerando…", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, headers: new Headers(), blob: () => Promise.reject(new TypeError("network")) } as unknown as Response)
    expect(await baixarDocumento("/api/documentos/mapa", "x.pdf")).toBe("O servidor não respondeu. Tente de novo.")
    expect(clique).not.toHaveBeenCalled()
  })
})
