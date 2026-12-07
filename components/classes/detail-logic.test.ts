import { describe, expect, it } from "vitest"

import {
  aulasSemSalaDaTurma,
  dadosDaTurma,
  disciplinasDaTurma,
  gradeDaTurma,
} from "./detail-logic"
import { turmas } from "./classes-data"

const porId = (id: string) => {
  const turma = turmas.find((t) => t.id === id)
  if (!turma) throw new Error(`turma ${id} não existe no fixture`)
  return turma
}

const a912 = porId("912c-manha")
const a911 = porId("911c-manha")

/** Aula como a loja guarda: o que a pessoa escreveu no diálogo. */
const aulaManual = (ajustes: Record<string, unknown> = {}) => ({
  disciplina: "Física",
  docente: "",
  alunos: null,
  local: "referencia",
  ...ajustes,
})

describe("gradeDaTurma", () => {
  it("fills the 30 slots of the week and leaves one free", () => {
    const grade = gradeDaTurma(a912)
    expect(grade).toHaveLength(30)
    expect(grade.filter((a) => a.tipo === "vaga")).toHaveLength(1)
  })

  it("puts the class reference room in the regular classes", () => {
    const grade = gradeDaTurma(a912)
    const biologia = grade.filter((a) => a.disciplina === "Biologia")
    expect(biologia.length).toBeGreaterThan(0)
    expect(biologia.every((a) => a.sala === "BPRI-1-24")).toBe(true)
  })

  it("sends the course subject to its own lab", () => {
    const grade = gradeDaTurma(a912)
    const web = grade.filter((a) => a.disciplina === "Programação Web")
    expect(web.length).toBeGreaterThan(0)
    expect(web.every((a) => a.sala === "BINF-1-02")).toBe(true)
    expect(web.every((a) => a.tipo === "laboratorio")).toBe(true)
  })

  it("keeps physical education outside the room", () => {
    const grade = gradeDaTurma(a912)
    expect(
      grade.every((a) => a.disciplina !== "Educação Física" || a.tipo === "fora"),
    ).toBe(true)
  })

  it("keeps classes in the grid when the class has no room yet", () => {
    const grade = gradeDaTurma(a911)
    const referencia = grade.filter((a) => a.tipo === "referencia")
    expect(referencia.length).toBeGreaterThan(0)
    expect(referencia.every((a) => a.sala === null)).toBe(true)
  })

  it("uses the shift timetable of the class", () => {
    const noite = gradeDaTurma(porId("3p-eng-civil-noite"))
    expect(noite.find((a) => a.periodo === 1)?.horario).toBe("18h30")
  })

  /*
    A grade nasce do template do turno, mas o que a pessoa escreve no diálogo de
    aula é a palavra final sobre aquela faixa. É assim que a tela mostra a aula
    que acabou de ser incluída sem precisar de servidor.
  */
  it("shows the class the person added in the slot it was added", () => {
    const comAula = { ...a912, gradeEditada: { "Quinta-6": aulaManual() } }
    const celula = gradeDaTurma(comAula).find(
      (a) => a.dia === "Quinta" && a.periodo === 6,
    )
    expect(celula).toMatchObject({
      disciplina: "Física",
      tipo: "referencia",
      sala: "BPRI-1-24",
    })
  })

  it("shows the room chosen for the class when it is not the reference room", () => {
    const noLab = {
      ...a912,
      gradeEditada: {
        "Quinta-6": aulaManual({ local: "BINF-1-02" }),
        "Segunda-1": aulaManual({ local: "fora" }),
      },
    }
    const grade = gradeDaTurma(noLab)
    expect(grade.find((a) => a.dia === "Quinta" && a.periodo === 6)).toMatchObject({
      tipo: "laboratorio",
      sala: "BINF-1-02",
    })
    expect(grade.find((a) => a.dia === "Segunda" && a.periodo === 1)).toMatchObject({
      tipo: "fora",
      sala: null,
    })
  })

  it("shows an excluded class as a free slot", () => {
    const semAula = { ...a912, gradeEditada: { "Segunda-1": null } }
    expect(gradeDaTurma(semAula)[0]).toMatchObject({
      disciplina: "Aula vaga",
      tipo: "vaga",
    })
  })

  it("keeps the teacher written for the class", () => {
    const comDocente = {
      ...a912,
      gradeEditada: { "Quinta-6": aulaManual({ docente: "Ana Buarque" }) },
    }
    const celula = gradeDaTurma(comDocente).find(
      (a) => a.dia === "Quinta" && a.periodo === 6,
    )
    expect(celula?.docente).toBe("Ana Buarque")
    // E a tabela de disciplinas diz o mesmo docente para a mesma aula.
    expect(
      disciplinasDaTurma(comDocente).find((d) => d.disciplina === "Física")?.docente,
    ).toBe("Ana Buarque")
  })

  /*
    Ajuste de disciplina: a sala só daquela disciplina muda, e muda em todas as
    faixas dela — é assim que uma disciplina com mais alunos sai da sala da turma.
  */
  it("puts the adjusted room in every slot of that subject", () => {
    const ajustada = { ...a912, ajustes: { Biologia: "BPRI-1-04" } }
    const grade = gradeDaTurma(ajustada)
    expect(
      grade
        .filter((a) => a.disciplina === "Biologia")
        .every((a) => a.sala === "BPRI-1-04"),
    ).toBe(true)
    // As outras disciplinas continuam na sala de referência.
    expect(grade.find((a) => a.disciplina === "História")?.sala).toBe("BPRI-1-24")
  })

  it("never gives a room to the subject that happens outside the room", () => {
    const ajustada = { ...a912, ajustes: { "Educação Física": "BPRI-1-04" } }
    expect(
      gradeDaTurma(ajustada).find((a) => a.disciplina === "Educação Física")?.sala,
    ).toBeNull()
  })

  it("does not put two classes of the shift in the same slots", () => {
    // Mesma sala, horários diferentes: senão a alocação nunca veria sala
    // parcialmente livre.
    const das = (id: string) =>
      new Set(
        gradeDaTurma(porId(id))
          .filter((a) => a.tipo === "referencia")
          .map((a) => `${a.dia}-${a.periodo}`),
      )
    const a911 = das("911c-manha")
    const a912 = das("912c-manha")
    const compartilhados = [...a912].filter((h) => a911.has(h)).length
    expect(compartilhados).toBeLessThan(a912.size)
    expect(compartilhados).toBeGreaterThan(0)
  })
})

describe("dadosDaTurma", () => {
  it("reports the numbers the prototype shows for 912C", () => {
    expect(dadosDaTurma(a912, 0.5)).toEqual({
      situacao: "alocada",
      sala: "BPRI-1-24",
      cadeiras: 40,
      estimativa: 35,
      quantidade: 35,
      bloco: "Bloco de Informática",
      aulasNaSemana: 29,
      origem: "horário oficial",
      turmaOrigem: "911C (ano letivo 2025.1/2025.2) · 30 aprovados + 5 repetentes",
      estimativaAlteradaEm: "10/02/2026",
    })
  })

  it("leaves what the design does not say unset", () => {
    const dados = dadosDaTurma(a911, 0.5)
    expect(dados.situacao).toBe("sem-sala")
    expect(dados.sala).toBeNull()
    expect(dados.turmaOrigem).toBeNull()
    expect(dados.estimativaAlteradaEm).toBeNull()
  })

  it("counts the class without an estimate as unknown, not zero", () => {
    expect(dadosDaTurma(porId("1p-gestao-turismo-noite"), 0.5).estimativa).toBeNull()
  })

  it("considers the biggest subject when counting the class", () => {
    // A quantidade considerada é o maior grupo que a sala precisa sentar.
    expect(dadosDaTurma({ ...a912, qtdDisciplina: { Biologia: 42 } }, 0.5).quantidade).toBe(42)
    expect(dadosDaTurma({ ...a912, qtdDisciplina: { Biologia: 12 } }, 0.5).quantidade).toBe(35)
  })
})

describe("disciplinasDaTurma", () => {
  it("lists each subject once, in the order the prototype lists them", () => {
    const disciplinas = disciplinasDaTurma(a912)
    expect(disciplinas.map((d) => d.disciplina)).toEqual([
      "Biologia",
      "Língua Inglesa",
      "Programação Web",
      "Sociologia",
      "Língua Portuguesa",
      "História",
      "Educação Física",
      "Química",
    ])
    expect(disciplinas[0]).toEqual({
      disciplina: "Biologia",
      docente: "Tânia Rocha",
      alunos: 35,
      sala: "BPRI-1-24",
      origem: "Sala de referência",
      ajustaSala: true,
    })
  })

  it("offers Ajustar sala only where the class uses the reference room", () => {
    const disciplinas = disciplinasDaTurma(a912)
    const web = disciplinas.find((d) => d.disciplina === "Programação Web")
    const fisica = disciplinas.find((d) => d.disciplina === "Educação Física")
    expect(web).toMatchObject({ origem: "Horário oficial", ajustaSala: false })
    expect(fisica).toMatchObject({
      origem: "Disciplina fora da sala",
      ajustaSala: false,
    })
  })

  it("shows the quantity and the teacher written for the subject", () => {
    const comAjuste = {
      ...a912,
      qtdDisciplina: { Biologia: 22 },
      docentes: { Biologia: "Ana Buarque" },
    }
    expect(disciplinasDaTurma(comAjuste).find((d) => d.disciplina === "Biologia")).toMatchObject(
      { alunos: 22, docente: "Ana Buarque" },
    )
    // As outras disciplinas não mudam.
    expect(disciplinasDaTurma(comAjuste).find((d) => d.disciplina === "História")).toMatchObject(
      { alunos: 35, docente: "Igor Fontes" },
    )
  })

  it("shows the adjusted room in the table of subjects", () => {
    const ajustada = { ...a912, ajustes: { Biologia: "BPRI-1-04" } }
    expect(
      disciplinasDaTurma(ajustada).find((d) => d.disciplina === "Biologia")?.sala,
    ).toBe("BPRI-1-04")
  })
})

describe("aulasSemSalaDaTurma", () => {
  it("shows the class pendências of that same class", () => {
    expect(aulasSemSalaDaTurma(a912)).toEqual([
      {
        id: "aula-912c-fisica",
        disciplina: "Física",
        quando: "quinta-feira, 2ª aula da manhã",
        motivo: "Aula sem sala",
      },
    ])
  })

  it("is empty for a class without those pendências", () => {
    expect(aulasSemSalaDaTurma(porId("721c-tarde"))).toEqual([])
  })
})
