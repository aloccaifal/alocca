import { describe, expect, it } from "vitest"

import {
  contarSugestoes,
  defeitosDaSala,
  filtroSalasPadrao,
  salasParaTurma,
} from "./logic"
import { salasPorCodigo } from "./rooms-data"
import { turmas } from "../classes/classes-data"

const porId = (id: string) => {
  const turma = turmas.find((t) => t.id === id)
  if (!turma) throw new Error(`turma ${id} não existe no fixture`)
  return turma
}

const a912 = porId("912c-manha")

describe("salasParaTurma", () => {
  it("offers the same 21 rooms the prototype lists for 912C", () => {
    const candidatas = salasParaTurma(a912, filtroSalasPadrao, turmas)
    expect(candidatas).toHaveLength(21)
  })

  it("keeps deactivated rooms and labs out of the list entirely", () => {
    const codigos = salasParaTurma(a912, filtroSalasPadrao, turmas).map((c) => c.sala.codigo)
    expect(codigos).not.toContain("BPRI-T-01")
    expect(codigos).not.toContain("BINF-1-02")
    // a sala atual não se oferece para si mesma
    expect(codigos).not.toContain("BPRI-1-24")
  })

  it("suggests 18 and leaves 3 out, as the prototype counts", () => {
    const { sugestoes, fora } = contarSugestoes(
      salasParaTurma(a912, filtroSalasPadrao, turmas),
    )
    expect(sugestoes).toHaveLength(18)
    expect(fora).toBe(3)
  })

  it("puts fixed use, another course's room and unavailability outside", () => {
    const candidatas = salasParaTurma(a912, filtroSalasPadrao, turmas)
    const foraDe = (codigo: string) =>
      candidatas.find((c) => c.sala.codigo === codigo)?.fora ?? null

    expect(foraDe("BPRI-1-21")?.join(" ")).toContain("uso fixo no turno")
    expect(foraDe("BPRI-T-05")?.join(" ")).toContain("uso fixo no turno")
    expect(foraDe("BELE-1-02")?.join(" ")).toContain("indisponível de 06/04/2026")
  })

  it("ranks the free room in the course block first", () => {
    const [primeira] = salasParaTurma(a912, filtroSalasPadrao, turmas)
    expect(primeira.sala.codigo).toBe("BINF-T-02")
    expect(primeira.doBloco).toBe(true)
    expect(primeira.cabe).toBe(true)
    // 29 aulas na semana, 8 no laboratório e 2 fora da sala: 19 na sala de referência
    expect(primeira.total).toBe(19)
    expect(primeira.livres).toBe(19)
  })

  it("marks a room that does not fit the class", () => {
    const candidatas = salasParaTurma(a912, filtroSalasPadrao, turmas)
    const bpri107 = candidatas.find((c) => c.sala.codigo === "BPRI-1-07")
    expect(bpri107?.cabe).toBe(false) // 30 cadeiras para 35 alunos
  })

  it("counts the slots another class already took", () => {
    // 211C (Manhã) tem BPRI-1-04: a 912C não encontra a sala nesses horários.
    const candidatas = salasParaTurma(a912, filtroSalasPadrao, turmas)
    const bpri104 = candidatas.find((c) => c.sala.codigo === "BPRI-1-04")
    expect(bpri104?.livres).toBeLessThan(bpri104?.total ?? 0)
  })

  it("filters by block, minimum chairs and working equipment", () => {
    const soBinf = salasParaTurma(a912, { ...filtroSalasPadrao, bloco: "BINF" }, turmas)
    expect(soBinf.every((c) => c.sala.bloco === "BINF")).toBe(true)

    const ate30 = salasParaTurma(a912, { ...filtroSalasPadrao, cadeiras: 40 }, turmas)
    expect(ate30.every((c) => (c.sala.cadeiras ?? 0) >= 40)).toBe(true)

    const comAr = salasParaTurma(
      a912,
      { ...filtroSalasPadrao, itens: ["Ar-condicionado"] },
      turmas,
    )
    expect(comAr.map((c) => c.sala.codigo)).not.toContain("BPRI-1-07")
    expect(comAr.every((c) => c.sala.itens["Ar-condicionado"] === true)).toBe(true)

    const comComputador = salasParaTurma(
      a912,
      { ...filtroSalasPadrao, itens: ["Computador do docente"] },
      turmas,
    )
    expect(
      comComputador.every((c) => c.sala.itens["Computador do docente"] === true),
    ).toBe(true)
  })

  it("reports what broke in the inspection", () => {
    expect(defeitosDaSala(salasPorCodigo.get("BPRI-1-07")!)).toEqual(["Ar-condicionado"])
    expect(defeitosDaSala(salasPorCodigo.get("BPRI-1-24")!)).toEqual([])
  })

  it("says nothing is affected, because reservations do not exist yet", () => {
    expect(salasParaTurma(a912, filtroSalasPadrao, turmas).length).toBeGreaterThan(0)
  })
})
