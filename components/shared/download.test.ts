import { describe, expect, it } from "vitest"

import { nomeDoAnexo } from "./download"

describe("nomeDoAnexo", () => {
  it("prefere o nome codificado, com acento", () => {
    expect(nomeDoAnexo(`attachment; filename="formulario_vistoria_bloco_de_quimica.pdf"; filename*=UTF-8''formul%C3%A1rio.pdf`, "x.pdf")).toBe("formulário.pdf")
  })

  it("sem o codificado, usa o simples; sem cabeçalho, o padrão", () => {
    expect(nomeDoAnexo(`attachment; filename="mapa_salas_2027.1.pdf"`, "x.pdf")).toBe("mapa_salas_2027.1.pdf")
    expect(nomeDoAnexo(null, "x.pdf")).toBe("x.pdf")
  })
})
