import type { disponibilidade } from "@aloca/contracts"
import { describe, expect, it } from "vitest"

import { csvDoUso, nomeDoCsvDoUso } from "./usage-export"

const sala = (codigo: string, capacidade: number | null, taxaDeUso: number, aproveitamento: number | null): disponibilidade.UsoDaSalaNoSemestre => ({
  sala: { id: 1, codigo, bloco: { id: 1, sigla: "BPRI" }, tipo: "convencional", capacidade, defeitos: [] },
  indicadores: { faixasComUso: 56, faixasDaSemana: 90, taxaDeUso, aproveitamento },
})

const uso = (parcial: Partial<disponibilidade.UsoDasSalas> = {}): disponibilidade.UsoDasSalas => ({
  semestre: { id: 1, codigo: "2026.1" },
  naData: "2026-03-02",
  dias: [1, 2, 3, 4, 5],
  faixasDaSemana: 90,
  salas: [],
  taxaDeUsoMedia: null,
  aproveitamento: null,
  turmasAcimaDaCapacidade: 0,
  turmasComSobra: [],
  limiteSobraCadeiras: 0.5,
  ...parcial,
})

const linhas = (csv: string) => csv.replace(/^﻿/, "").trimEnd().split("\r\n")

describe("csvDoUso", () => {
  it("writes the rooms in the given order, with percentages as numbers and '?' without capacity", () => {
    const csv = csvDoUso(uso(), [sala("BPRI-1-03", 30, 0.904, 0.5), sala("BPRI-1-02", null, 0.2, null)])
    expect(csv.startsWith("﻿")).toBe(true)
    expect(linhas(csv)).toEqual([
      "Sala;Bloco;Cadeiras;Taxa de uso (%);Faixas com uso;Faixas da semana;Aproveitamento (%)",
      "BPRI-1-03;BPRI;30;90;56;90;50",
      "BPRI-1-02;BPRI;?;20;56;90;",
    ])
  })

  it("adds the classes with spare seats after a blank line", () => {
    const csv = csvDoUso(
      uso({ turmasComSobra: [{ turma: { id: 9, nome: "912C Manhã" }, quantidade: 30, sala: { codigo: "BPRI-1-24", capacidade: 80 } }] }),
      [],
    )
    expect(linhas(csv).slice(1)).toEqual(["", "Turma com sobra de cadeiras;Alunos considerados;Sala;Cadeiras", "912C;30;BPRI-1-24;80"])
  })

  it("quotes the separator and neutralizes text that looks like a formula", () => {
    const csv = csvDoUso(uso(), [sala("=1+1;X", 30, 0.5, 0.5)])
    expect(linhas(csv)[1].startsWith(`"'=1+1;X";`)).toBe(true)
  })
})

describe("nomeDoCsvDoUso", () => {
  const blocos = [{ id: 2, sigla: "BINF" }]
  it("names the file after the semester, the room type and the block", () => {
    expect(nomeDoCsvDoUso("2026.1", { tipo: "convencional" }, blocos)).toBe("uso_salas_2026.1_salas_convencionais.csv")
    expect(nomeDoCsvDoUso("2026.1", { tipo: "laboratorio", blocoId: 2 }, blocos)).toBe("uso_salas_2026.1_laboratorios_binf.csv")
  })
})
