import { describe, expect, it } from "vitest"

import { conferirAula, propostaDoBanco, type PropostaAula } from "./lesson-editor"
import { turmas, type Turma } from "./classes-data"

const porId = (id: string) => {
  const turma = turmas.find((t) => t.id === id)
  if (!turma) throw new Error(`turma ${id} não existe no fixture`)
  return turma
}

const a912 = porId("912c-manha")

/*
 * Outra turma do mesmo turno na mesma sala de referência, deslocada de forma que
 * a Quinta 6ª — a faixa vaga da 912C — esteja tomada por ela. É o que faz uma
 * faixa estar tomada: ocupação não é cadastro, são as grades das turmas.
 */
const vizinha: Turma = {
  id: "vizinha-manha",
  codigo: "999C",
  ingresso: false,
  curso: "Desenvolvimento de Sistemas",
  turno: "Manhã",
  sala: "BPRI-1-24",
  variacao: 3,
}

/** Turma sem sala de referência sobre a mesma grade da 912C. */
const semSala: Turma = {
  ...a912,
  id: "sem-sala-manha",
  codigo: "998C",
  sala: undefined,
}

/*
 * Quinta 6ª é a única faixa vaga da 912C no modelo da manhã; Segunda 1ª tem
 * Biologia. Os testes usam as duas porque são as que a própria tela mostra.
 */
const proposta = (ajustes: Partial<PropostaAula> = {}): PropostaAula => ({
  disciplina: "Física",
  docente: "",
  alunos: null,
  local: "referencia",
  turno: "Manhã",
  dia: "Quinta",
  faixas: [6],
  ...ajustes,
})

const conferir = (p: PropostaAula, turma: Turma = a912, outras: Turma[] = turmas) =>
  conferirAula({ turma, turmas: outras, proposta: p })

describe("conferirAula", () => {
  it("lets the class into a free slot", () => {
    const r = conferir(proposta())
    expect(r.bloqueio).toBeNull()
    expect(r.destino).toBe("grade")
  })

  it("blocks a slot the class already uses", () => {
    // Duas aulas na mesma faixa não existem: a grade tem um lugar por horário.
    const r = conferir(proposta({ dia: "Segunda", faixas: [1] }))
    expect(r.bloqueio).toContain("Biologia")
  })

  it("does not block the slot the edited class itself occupies", () => {
    const r = conferir(
      proposta({ dia: "Segunda", faixas: [1], substituindo: "Segunda-1" }),
    )
    expect(r.bloqueio).toBeNull()
  })

  it("needs a subject", () => {
    expect(conferir(proposta({ disciplina: "   " })).bloqueio).toContain("disciplina")
  })

  it("needs at least one time slot", () => {
    expect(conferir(proposta({ faixas: [] })).bloqueio).toContain("faixa")
  })

  it("sends a class outside the shift to the list without a room", () => {
    // Contraturno não tem grade nesta tela: a aula existe e espera sala em Encaixes.
    const r = conferir(proposta({ turno: "Noite" }))
    expect(r.destino).toBe("sem-sala")
    expect(r.aviso).toContain("contraturno")
  })

  it("sends the class to the list without a room when another class holds the room", () => {
    // Quinta 6ª é vaga para a 912C, mas a vizinha já está com a sala nela.
    const r = conferir(proposta(), a912, [...turmas, vizinha])
    expect(r.destino).toBe("sem-sala")
    expect(r.aviso).toContain("BPRI-1-24")
  })

  it("keeps the class in the grid while the class has no reference room", () => {
    // Falta a sala, não a aula: ela entra na grade e recebe a sala depois.
    const r = conferir(proposta(), semSala)
    expect(r.destino).toBe("grade")
    expect(r.aviso).toContain("sem sala de referência")
  })

  it("says nothing to warn about when the class lands in the reference room", () => {
    expect(conferir(proposta()).aviso).toBeNull()
  })
})

describe("propostaDoBanco", () => {
  const disciplinas = [
    { id: 9, disciplina: "Física", docente: "Davi Souza", alunos: null, sala: null, origem: "", ajustaSala: true },
    { id: 10, disciplina: "Educação Física", docente: "—", alunos: null, sala: null, origem: "", ajustaSala: false },
  ]
  const turnos = [
    { nome: "Manhã", faixas: [{ id: 41, ordem: 1 }, { id: 42, ordem: 2 }] },
    { nome: "Tarde", faixas: [{ id: 51, ordem: 1 }, { id: 52, ordem: 2 }] },
  ]

  it("proposta de aula vira dia e ids de faixa do banco", () => {
    expect(propostaDoBanco(proposta({ dia: "Quinta", faixas: [1, 2], disciplina: "física" }), { turmaId: 3, disciplinas, turnos })).toMatchObject({
      turmaId: 3,
      disciplinaTurmaId: 9,
      disciplina: "física",
      diaSemana: 4,
      faixaIds: [41, 42],
    })
  })

  it("disciplina nova não tem disciplinaTurmaId", () => {
    const r = propostaDoBanco(proposta({ disciplina: " Robótica " }), { turmaId: 3, disciplinas, turnos })
    expect(r.disciplinaTurmaId).toBeUndefined()
    expect(r.disciplina).toBe("Robótica")
  })

  it("acha a disciplina sem diferença de acento", () => {
    expect(propostaDoBanco(proposta({ disciplina: "educacao fisica" }), { turmaId: 3, disciplinas, turnos }).disciplinaTurmaId).toBe(10)
  })

  it("separa os docentes pela barra", () => {
    expect(propostaDoBanco(proposta({ docente: "Ana Lima / Caio Reis /" }), { turmaId: 3, disciplinas, turnos }).docentes).toEqual([
      "Ana Lima",
      "Caio Reis",
    ])
  })

  it("leva o id da aula que está sendo alterada", () => {
    expect(propostaDoBanco(proposta({ faixas: [1] }), { turmaId: 3, disciplinas, turnos, aulaId: 103 }).aulaId).toBe(103)
  })

  it("as faixas são as do turno escolhido: a 1ª da tarde é a da tarde", () => {
    expect(propostaDoBanco(proposta({ turno: "Tarde", faixas: [1, 2] }), { turmaId: 3, disciplinas, turnos }).faixaIds).toEqual([51, 52])
  })

  it("segunda é 1 e sexta é 5", () => {
    expect(propostaDoBanco(proposta({ dia: "Segunda", faixas: [1] }), { turmaId: 3, disciplinas, turnos }).diaSemana).toBe(1)
    expect(propostaDoBanco(proposta({ dia: "Sexta", faixas: [1] }), { turmaId: 3, disciplinas, turnos }).diaSemana).toBe(5)
  })

  it("laboratório vira o nome do horário; sala de referência, nenhum", () => {
    expect(propostaDoBanco(proposta({ local: "Lab. Informática 1", faixas: [1] }), { turmaId: 3, disciplinas, turnos }).laboratorioNoHorario).toBe(
      "Lab. Informática 1",
    )
    expect(propostaDoBanco(proposta({ faixas: [1] }), { turmaId: 3, disciplinas, turnos }).laboratorioNoHorario).toBeNull()
  })
})
