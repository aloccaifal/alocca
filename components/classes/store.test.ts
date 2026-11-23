import { beforeEach, describe, expect, it } from "vitest"

import {
  aplicarHorarioOficial,
  resetarTurmas,
  restaurarHorarioDoBanco,
  turmasAtuais,
} from "./store"

const turmaPorId = (id: string) => turmasAtuais().find((t) => t.id === id)

describe("id das turmas que vêm do horário oficial", () => {
  beforeEach(resetarTurmas)

  const aula = (codigo: string, turno: "Manhã" | "Tarde" | "Noite" = "Manhã") => ({
    curso: "Artesanato",
    codigo,
    turno,
    dia: "Segunda" as const,
    faixa: 1,
    disciplina: "Desenho",
    docente: "",
    local: "",
  })

  it("restaurar do banco gera id que cabe na URL sem codificar", () => {
    restaurarHorarioDoBanco([aula("PROEJA EM ARTESANATO - 1º P")])
    expect(turmaPorId("proeja-em-artesanato-1-p-manha")?.codigo).toBe("PROEJA EM ARTESANATO - 1º P")
  })

  it("aplicar o horário oficial gera o mesmo id", () => {
    aplicarHorarioOficial([aula("777Z", "Noite"), aula("888Q")])
    expect(turmaPorId("777z-noite")).toBeDefined()
    expect(turmaPorId("888q-manha")).toBeDefined()
  })

  it("turma do banco que já existe no fixture continua com o id do fixture", () => {
    restaurarHorarioDoBanco([aula("211C")])
    expect(turmaPorId("211c-manha")?.gradeEditada).toBeDefined()
  })
})
