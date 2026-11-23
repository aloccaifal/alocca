import type { cadastros } from "@aloca/contracts"
import { describe, expect, it } from "vitest"

import { blocosDaTela, salaDaTela } from "./room-adapter"

const base: cadastros.SalaDaLista = {
  id: 7,
  codigo: "BPRI-T-01",
  bloco: { id: 1, sigla: "BPRI", nome: "Bloco Principal" },
  andar: 0,
  tipo: "convencional",
  nomeNoHorario: null,
  situacao: "ativa",
  indisponibilidade: null,
  capacidade: 40,
  defeitos: [],
  ultimaVistoria: "2026-03-10",
}

describe("salaDaTela", () => {
  it("converte uma sala convencional do térreo", () => {
    expect(salaDaTela(base)).toEqual({
      id: 7,
      codigo: "BPRI-T-01",
      bloco: "BPRI",
      andar: "Térreo",
      tipo: "Sala convencional",
      cadeiras: 40,
      situacao: "Ativa",
      itens: {},
      vistoria: "2026-03-10",
      indisponivel: null,
      lab: null,
      medicao: {},
      observacoes: "",
    })
  })

  it("converte laboratório, andar e nome no horário", () => {
    const sala = salaDaTela({ ...base, andar: 2, tipo: "laboratorio", nomeNoHorario: "LAB. 1-02 (40)" })
    expect(sala.tipo).toBe("Laboratório")
    expect(sala.andar).toBe("2º andar")
    expect(sala.lab).toBe("LAB. 1-02 (40)")
  })

  it("converte desativada e trata indisponível como ativa", () => {
    expect(salaDaTela({ ...base, situacao: "desativada" }).situacao).toBe("Desativada")
    expect(salaDaTela({ ...base, situacao: "indisponivel" }).situacao).toBe("Ativa")
  })

  it("converte a indisponibilidade e a capacidade desconhecida", () => {
    const sala = salaDaTela({
      ...base,
      capacidade: null,
      indisponibilidade: { id: 3, de: "2026-04-01", ate: "2026-04-05", motivo: "Reforma" },
    })
    expect(sala.indisponivel).toEqual({ de: "2026-04-01", ate: "2026-04-05", motivo: "Reforma" })
    expect(sala.cadeiras).toBeNull()
  })
})

describe("blocosDaTela", () => {
  it("indexa o nome pela sigla", () => {
    expect(blocosDaTela([{ id: 1, sigla: "BPRI", nome: "Bloco Principal", salas: 3 }])).toEqual({ BPRI: "Bloco Principal" })
  })
})

describe("salaDaTela: o que a lista já sabe da vistoria", () => {
  it("os defeitos da última vistoria vêm como itens com defeito, para a sala não parecer sem nenhum", () => {
    expect(salaDaTela({ ...base, defeitos: ["Projetor", "Ar-condicionado"] }).itens).toEqual({
      Projetor: false,
      "Ar-condicionado": false,
    })
  })
})
