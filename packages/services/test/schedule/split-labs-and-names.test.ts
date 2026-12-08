/**
 * Turma dividida em dois laboratórios (RF021) e turma cadastrada só com o código: a importação e a
 * planilha modelo tratam as duas como a semente e a modelagem.
 */
import { type Executor, schema } from "@aloca/database"
import { and, eq, inArray, isNull, sql } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { incluirTurma } from "../../src/allocation/classes"
import { pendenciasDoSemestre } from "../../src/allocation/fits"
import { alterarAula, incluirAula, trocarDisciplinaDaAula } from "../../src/allocation/lessons"
import { importarHorarioOficial } from "../../src/schedule/official-import"
import { lerHorarioOficial } from "../../src/schedule/official-read"
import { lerPlanilhaDoHorario } from "../../src/schedule/spreadsheet-import"
import { recusa, usarBancoDeDemonstracao } from "../support"
import { horarioBase, linha, payload } from "./helpers"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function idDe(db: Executor, tabela: "semestre" | "curso", valor: string) {
  const coluna = tabela === "semestre" ? schema.semestre.codigo : schema.curso.sigla
  const [l] = await db.select({ id: schema[tabela].id }).from(schema[tabela]).where(eq(coluna, valor))
  return l.id
}

/** A Física da 941A na terça, 3ª aula, dividida entre dois laboratórios, cada um com um docente. */
const dividida = (ordem: "assim" | "invertida" = "assim") => {
  const labs = [
    linha({ dia: "Terça", order: 3, disciplina: "Física", docente: "Ana Ribeiro", lab: "LAB. 1-04 (30)" }),
    linha({ dia: "Terça", order: 3, disciplina: "Física", docente: "Bruno Leal", lab: "LAB 1-03 (30)" }),
  ]
  return [...horarioBase().filter((l) => l.disciplina !== "Física"), ...(ordem === "assim" ? labs : labs.reverse())]
}

async function fisicaDa941A(db: Executor) {
  return db
    .select({ aula: schema.aula })
    .from(schema.aula)
    .innerJoin(schema.disciplinaTurma, eq(schema.disciplinaTurma.id, schema.aula.disciplinaTurmaId))
    .innerJoin(schema.disciplina, eq(schema.disciplina.id, schema.disciplinaTurma.disciplinaId))
    .innerJoin(schema.turma, eq(schema.turma.id, schema.disciplinaTurma.turmaId))
    .where(and(eq(schema.turma.nome, "941A Manhã"), eq(schema.disciplina.nome, "Física"), isNull(schema.aula.vigenteAte)))
}

const TITULOS = "Curso;Turma;Turno;Dia;Aula;Disciplina;Docente;Laboratório"
const csv = (...linhas: string[]) => Buffer.from([TITULOS, ...linhas].join("\n"), "utf8")

/** Cada grupo da Física: o laboratório, as salas alocadas e os docentes da própria aula. */
async function gruposDaFisica(db: Executor) {
  const fisica = await fisicaDa941A(db)
  const grupos = []
  for (const { aula } of fisica) {
    const salas = await db
      .select({ codigo: schema.sala.codigo, origem: schema.alocacao.origem })
      .from(schema.alocacao)
      .innerJoin(schema.sala, eq(schema.sala.id, schema.alocacao.salaId))
      .where(eq(schema.alocacao.aulaId, aula.id))
      .orderBy(schema.sala.codigo)
    const docentes = await db
      .select({ nome: schema.docente.nome })
      .from(schema.aulaDocente)
      .innerJoin(schema.docente, eq(schema.docente.id, schema.aulaDocente.docenteId))
      .where(eq(schema.aulaDocente.aulaId, aula.id))
      .orderBy(schema.docente.nome)
    const faixas = await db.select({ id: schema.aulaFaixa.faixaHorarioId }).from(schema.aulaFaixa).where(eq(schema.aulaFaixa.aulaId, aula.id))
    grupos.push({ aula, lab: aula.laboratorioNoHorario, salas, docentes: docentes.map((d) => d.nome), faixas: faixas.map((f) => f.id) })
  }
  return grupos.sort((a, b) => (a.lab ?? "").localeCompare(b.lab ?? "") || a.faixas[0] - b.faixas[0])
}

describe("turma dividida em dois laboratórios (RF021)", () => {
  it("RF021: dividida em LAB. 1-04 e LAB 1-03 na terça, vira duas aulas na mesma faixa, com docentes e laboratórios diferentes", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const r = await importarHorarioOficial(ctx, payload(dividida()))
      expect(r).toMatchObject({ novas: 4, pendencias: [] })

      const grupos = await gruposDaFisica(db)
      expect(grupos.map(({ lab, salas, docentes }) => ({ lab, salas, docentes }))).toEqual([
        { lab: "LAB 1-03 (30)", salas: [{ codigo: "BINF-1-03", origem: "horario_oficial" }], docentes: ["Bruno Leal"] },
        { lab: "LAB. 1-04 (30)", salas: [{ codigo: "BINF-1-04", origem: "horario_oficial" }], docentes: ["Ana Ribeiro"] },
      ])
      // As duas aulas na mesma faixa, da mesma disciplina da turma.
      expect(grupos[0].faixas).toEqual(grupos[1].faixas)
      expect(grupos[0].aula.disciplinaTurmaId).toBe(grupos[1].aula.disciplinaTurmaId)
      // A disciplina da turma tem os dois docentes, como antes.
      const docentes = await db
        .select({ nome: schema.docente.nome })
        .from(schema.disciplinaTurmaDocente)
        .innerJoin(schema.docente, eq(schema.docente.id, schema.disciplinaTurmaDocente.docenteId))
        .where(eq(schema.disciplinaTurmaDocente.disciplinaTurmaId, grupos[0].aula.disciplinaTurmaId))
        .orderBy(schema.docente.nome)
      expect(docentes.map((d) => d.nome)).toEqual(["Ana Ribeiro", "Bruno Leal"])
    })
  })

  it("a mesma disciplina no mesmo laboratório duas vezes na faixa é um grupo só, com os docentes das duas linhas", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const repetida = linha({ dia: "Terça", order: 4, disciplina: "Física", docente: "Bruno Leal", lab: "LAB 1-03 (30)" })
      const r = await importarHorarioOficial(ctx, payload([...dividida(), repetida, { ...repetida, docente: "Caio Ramos", lab: "lab 1-03 (30)" }]))
      expect(r.pendencias).toEqual([])
      const grupos = await gruposDaFisica(db)
      expect(grupos.map((g) => [g.lab, g.docentes])).toEqual([
        ["LAB 1-03 (30)", ["Bruno Leal", "Caio Ramos"]],
        ["LAB. 1-04 (30)", ["Ana Ribeiro"]],
      ])
    })
  })

  it("com um dos laboratórios ocupado, o grupo do outro fica no laboratório dele, e o ocupado vira pendência", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // A 941B já está no LAB 1-03 na terça, 3ª aula.
      const da941B = linha({ schoolClass: "941B", dia: "Terça", order: 3, disciplina: "Química", docente: "Carla Dias", lab: "LAB 1-03 (30)" })
      await importarHorarioOficial(ctx, payload([...horarioBase(), da941B]))
      const r = await importarHorarioOficial(ctx, payload([...dividida(), da941B], { valeAPartirDe: "2026-09-01" }))
      // A Física de antes passa a ser o grupo do LAB 1-03, que está ocupado; o do LAB. 1-04 é incluído.
      expect(r.mudancas.filter((m) => m.disciplina === "Física").map((m) => [m.tipo, m.depois]).sort()).toEqual([
        ["em_conflito", "Terça, 3ª aula da manhã, LAB 1-03 (30)"],
        ["incluida", "Terça, 3ª aula da manhã, LAB. 1-04 (30)"],
      ])

      const grupos = await gruposDaFisica(db)
      expect(grupos.map((g) => [g.lab, g.salas.map((s) => s.codigo)])).toEqual([
        ["LAB 1-03 (30)", []],
        ["LAB. 1-04 (30)", ["BINF-1-04"]],
      ])
      const { itens } = await pendenciasDoSemestre(ctx, { semestreId: await idDe(db, "semestre", "2026.2") })
      expect(itens.find((p) => p.aulaId === grupos[0].aula.id)).toMatchObject({ tipo: "laboratorio_sem_sala" })
      expect(itens.find((p) => p.aulaId === grupos[1].aula.id)).toBeUndefined()
    })
  })

  it("com os dois laboratórios ocupados, os dois grupos ficam sem sala", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const outras = [
        linha({ schoolClass: "941B", dia: "Terça", order: 3, disciplina: "Química", docente: "Carla Dias", lab: "LAB 1-03 (30)" }),
        linha({ schoolClass: "941C", dia: "Terça", order: 3, disciplina: "Química", docente: "Carla Dias", lab: "LAB. 1-04 (30)" }),
      ]
      await importarHorarioOficial(ctx, payload([...horarioBase(), ...outras]))
      const r = await importarHorarioOficial(ctx, payload([...dividida(), ...outras], { valeAPartirDe: "2026-09-01" }))
      expect(r.mudancas.filter((m) => m.disciplina === "Física").map((m) => m.tipo).sort()).toEqual(["em_conflito", "incluida"])
      const grupos = await gruposDaFisica(db)
      expect(grupos.map((g) => g.salas)).toEqual([[], []])
    })
  })

  it("são as mesmas aulas na reimportação, com os laboratórios em outra ordem", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(dividida()))
      const r = await importarHorarioOficial(ctx, payload(dividida("invertida"), { valeAPartirDe: "2026-09-01" }))
      expect(r).toMatchObject({ mantidas: 4, encerradas: 0, novas: 0, mudancas: [] })
    })
  })

  it("RF021: na reimportação com outro docente num grupo, a aula fica a mesma e só o docente dela muda", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(dividida()))
      const antes = await gruposDaFisica(db)
      const outroDocente = dividida().map((l) => (l.lab === "LAB 1-03 (30)" ? { ...l, docente: "Caio Ramos" } : l))
      const r = await importarHorarioOficial(ctx, payload(outroDocente, { valeAPartirDe: "2026-09-01" }))
      expect(r).toMatchObject({ mantidas: 4, novas: 0, mudancas: [] })
      const depois = await gruposDaFisica(db)
      expect(depois.map((g) => [g.aula.id, g.docentes])).toEqual([
        [antes[0].aula.id, ["Caio Ramos"]],
        [antes[1].aula.id, ["Ana Ribeiro"]],
      ])
    })
  })

  it("volta na leitura do horário como o PDF a traz: uma linha por laboratório, com o docente dela", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(dividida()))
      const { lessons } = await lerHorarioOficial(ctx, { semestre: "2026.2" })
      const fisica = lessons.filter((l) => l.schoolClass === "941A" && l.disciplina === "Física")
      expect(fisica.map((l) => [l.dia, l.order, l.lab, l.docente]).sort()).toEqual([
        ["Terça", 3, "LAB 1-03 (30)", "Bruno Leal"],
        ["Terça", 3, "LAB. 1-04 (30)", "Ana Ribeiro"],
      ])
      // A aula que não é dividida tem os docentes da disciplina.
      expect(lessons.find((l) => l.schoolClass === "941A" && l.disciplina === "Matemática")?.docente).toBe("Sílvia Moura")
    })
  })

  it("RF023: na tela da turma, o grupo troca de laboratório e fica com o docente dele", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(dividida()))
      const [lab103, lab104] = await gruposDaFisica(db)
      // Para o laboratório do outro grupo, não: seria a mesma disciplina duas vezes no mesmo laboratório.
      const noOutro = await recusa(
        alterarAula(ctx, { id: lab103.aula.id, diaSemana: 2, faixaIds: lab103.faixas, laboratorioNoHorario: "LAB. 1-04 (30)" }),
        "regra",
      )
      expect(noOutro.message).toBe("A turma já tem aula de Física na terça-feira nessa faixa.")

      // A turma já era dividida nessa faixa: não pede a confirmação de novo.
      const { aula } = await alterarAula(ctx, { id: lab103.aula.id, diaSemana: 2, faixaIds: lab103.faixas, laboratorioNoHorario: "LAB. 1-02 (40)" })
      const grupos = await gruposDaFisica(db)
      expect(grupos.find((g) => g.aula.id === aula.id)).toMatchObject({
        lab: "LAB. 1-02 (40)",
        salas: [{ codigo: "BINF-1-02", origem: "horario_oficial" }],
        docentes: ["Bruno Leal"],
      })
      expect(grupos.find((g) => g.aula.id === lab104.aula.id)).toMatchObject({ lab: "LAB. 1-04 (30)", docentes: ["Ana Ribeiro"] })
    })
  })

  it("RF023: na tela da turma, o grupo trocado de disciplina vai para o laboratório escolhido junto", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(dividida()))
      const [lab103] = await gruposDaFisica(db)
      // A Matemática da mesma turma, que tem aula na segunda.
      const [{ turmaId }] = await db
        .select({ turmaId: schema.disciplinaTurma.turmaId })
        .from(schema.disciplinaTurma)
        .where(eq(schema.disciplinaTurma.id, lab103.aula.disciplinaTurmaId))
      const [matematica] = await db
        .select({ id: schema.disciplinaTurma.id })
        .from(schema.disciplinaTurma)
        .innerJoin(schema.disciplina, eq(schema.disciplina.id, schema.disciplinaTurma.disciplinaId))
        .where(and(eq(schema.disciplinaTurma.turmaId, turmaId), eq(schema.disciplina.nome, "Matemática")))

      const { aula } = await trocarDisciplinaDaAula(ctx, {
        id: lab103.aula.id,
        disciplinaTurmaId: matematica.id,
        diaSemana: 2,
        faixaIds: lab103.faixas,
        laboratorioNoHorario: "LAB. 1-02 (40)",
      })
      const salas = await db
        .select({ codigo: schema.sala.codigo })
        .from(schema.alocacao)
        .innerJoin(schema.sala, eq(schema.sala.id, schema.alocacao.salaId))
        .where(eq(schema.alocacao.aulaId, aula.id))
      expect(aula.laboratorioNoHorario).toBe("LAB. 1-02 (40)")
      expect(salas.map((s) => s.codigo)).toEqual(["BINF-1-02"])
      // Sem o laboratório no pedido, a troca deixa a aula no que ela tinha.
      const [lab104] = await gruposDaFisica(db)
      const semLab = await trocarDisciplinaDaAula(ctx, { id: lab104.aula.id, disciplinaTurmaId: matematica.id, diaSemana: 2, faixaIds: lab104.faixas })
      expect(semLab.aula.laboratorioNoHorario).toBe("LAB. 1-04 (30)")
    })
  })

  it("a mesma disciplina em outro laboratório na faixa, incluída à mão, pede a confirmação da turma dividida", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const soUmLab = dividida().filter((l) => l.lab !== "LAB. 1-04 (30)")
      await importarHorarioOficial(ctx, payload(soUmLab))
      const [grupo] = await gruposDaFisica(db)
      const pedido = { disciplinaTurmaId: grupo.aula.disciplinaTurmaId, diaSemana: 2, faixaIds: grupo.faixas, laboratorioNoHorario: "LAB. 1-04 (30)" }
      const semConfirmar = await recusa(incluirAula(ctx, pedido), "regra")
      expect(semConfirmar.message).toBe(
        "A turma já tem aula de Física na terça-feira nessa faixa, em LAB 1-03 (30). Se a turma é dividida em laboratórios, um grupo em cada, confirme a turma dividida.",
      )
      await incluirAula(ctx, { ...pedido, confirmarTurmaDividida: true })
      expect((await gruposDaFisica(db)).map((g) => g.lab)).toEqual(["LAB 1-03 (30)", "LAB. 1-04 (30)"])
    })
  })

  it("na planilha, a mesma disciplina em laboratórios diferentes e disciplinas diferentes na faixa são aceitas", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const r = await lerPlanilhaDoHorario(ctx, {
        semestreId: await idDe(db, "semestre", "2026.2"),
        arquivo: csv(
          "DS;914C;Manhã;Terça;3;Física;Ana Ribeiro;LAB. 1-04 (30)",
          "DS;914C;Manhã;Terça;3;Física;Bruno Leal;BINF-1-03",
          "DS;914C;Manhã;Terça;3;Física;Caio Ramos;binf-1-03",
          "DS;914C;Manhã;Terça;3;Química;;BINF-1-02",
          "DS;914C;Manhã;Quarta;1;Física;;",
          "DS;914C;Manhã;Quarta;1;Física;;BINF-1-02",
        ),
      })
      // A Química na faixa da Física é a turma dividida em grupos: entra.
      expect(r.lessons.map((l) => [l.dia, l.order, l.disciplina, l.lab])).toEqual([
        ["Terça", 3, "Física", "LAB. 1-04 (30)"],
        ["Terça", 3, "Física", "LAB 1-03 (30)"],
        ["Terça", 3, "Química", "LAB. 1-02 (40)"],
        ["Quarta", 1, "Física", null],
      ])
      // Repetida é a mesma disciplina no mesmo laboratório, ou sem laboratório numa das linhas.
      expect(r.problemas.map((p) => [p.linha, p.problema])).toEqual([
        [4, "A turma já tem aula neste dia e faixa de horário na linha 3"],
        [7, "A turma já tem aula neste dia e faixa de horário na linha 6"],
      ])
    })
  })
})

describe("turma cadastrada só com o código", () => {
  it("a importação acha a turma no mesmo turno e não cria outra", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      const cursoId = await idDe(db, "curso", "DS")
      const a = await incluirTurma(ctx, { semestreId, cursoId, turnoId: 1, nome: "941A" })
      // A 941B só com o código é da tarde: as aulas da manhã dela são contraturno, não outra turma.
      const b = await incluirTurma(ctx, { semestreId, cursoId, turnoId: 2, nome: "941B" })

      await importarHorarioOficial(ctx, payload(horarioBase()))
      // A Física da 941A mudada à mão: na reimportação, a do PDF não entra, e a pendência traz o nome da turma no banco.
      const [fisica] = await db
        .select({ aula: schema.aula })
        .from(schema.aula)
        .innerJoin(schema.disciplinaTurma, eq(schema.disciplinaTurma.id, schema.aula.disciplinaTurmaId))
        .innerJoin(schema.disciplina, eq(schema.disciplina.id, schema.disciplinaTurma.disciplinaId))
        .where(and(eq(schema.disciplinaTurma.turmaId, a.id), eq(schema.disciplina.nome, "Física")))
      const [faixa] = await db.select().from(schema.aulaFaixa).where(eq(schema.aulaFaixa.aulaId, fisica.aula.id))
      await alterarAula(ctx, { id: fisica.aula.id, diaSemana: 5, faixaIds: [faixa.faixaHorarioId] })
      const r = await importarHorarioOficial(ctx, payload([...horarioBase(), linha({ order: 1, disciplina: "Biologia", docente: "Rui Melo" })]))
      expect(r.pendencias.map((p) => [p.turma, p.disciplina, p.motivo])).toEqual([["941A", "Física", "aula_manual"]])

      const turmas = await db
        .select({ id: schema.turma.id, nome: schema.turma.nome })
        .from(schema.turma)
        .where(and(eq(schema.turma.semestreId, semestreId), inArray(sql`lower(${schema.turma.nome})`, ["941a", "941a manhã", "941b", "941b manhã"])))
        .orderBy(schema.turma.nome)
      expect(turmas.map((t) => t.nome)).toEqual(["941A", "941B"])
      const daA = await db
        .select({ id: schema.disciplinaTurma.id })
        .from(schema.disciplinaTurma)
        .where(eq(schema.disciplinaTurma.turmaId, a.id))
      // Matemática, Física e Biologia: a disciplina da turma existe mesmo quando a aula não entra.
      expect(daA).toHaveLength(3)
      const daB = await db.select({ id: schema.disciplinaTurma.id }).from(schema.disciplinaTurma).where(eq(schema.disciplinaTurma.turmaId, b.id))
      expect(daB).toHaveLength(1)
    })
  })

  it("a turma de outro curso com o mesmo código é outra turma, e não empresta o turno", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      const edi = await idDe(db, "curso", "EDI")
      await incluirTurma(ctx, { semestreId, cursoId: edi, turnoId: 1, nome: "941A" })
      await incluirTurma(ctx, { semestreId, cursoId: edi, turnoId: 2, nome: "941B" })
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const turmas = await db
        .select({ nome: schema.turma.nome, curso: schema.curso.sigla })
        .from(schema.turma)
        .innerJoin(schema.curso, eq(schema.curso.id, schema.turma.cursoId))
        .where(and(eq(schema.turma.semestreId, semestreId), inArray(sql`lower(${schema.turma.nome})`, ["941a", "941a manhã", "941b", "941b manhã", "941b tarde"])))
        .orderBy(schema.turma.nome)
      expect(turmas).toEqual([
        { nome: "941A", curso: "EDI" },
        { nome: "941A Manhã", curso: "DS" },
        { nome: "941B", curso: "EDI" },
        { nome: "941B Manhã", curso: "DS" },
      ])
    })
  })

  it("recusa o mesmo código em dois cursos, e a turma de mesmo nome que já é de outro curso", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const doisCursos = await recusa(
        importarHorarioOficial(ctx, payload([...horarioBase(), linha({ courseAcronym: "EDI", courseName: "Edificações", dia: "Sexta", disciplina: "Desenho" })])),
        "regra",
      )
      expect(doisCursos.message).toBe("A turma 941A aparece em dois cursos no horário (DS e EDI). Confira o curso de cada página.")
      // O código não diferencia caixa: "941a" é a mesma turma.
      const semCaixa = await recusa(
        importarHorarioOficial(ctx, payload([...horarioBase(), linha({ schoolClass: "941a", courseAcronym: "EDI", courseName: "Edificações", dia: "Sexta", disciplina: "Desenho" })])),
        "regra",
      )
      expect(semCaixa.message).toBe("A turma 941A aparece em dois cursos no horário (DS e EDI). Confira o curso de cada página.")

      await incluirTurma(ctx, { semestreId: await idDe(db, "semestre", "2026.2"), cursoId: await idDe(db, "curso", "EDI"), turnoId: 1, nome: "941A Manhã" })
      const outroCurso = await recusa(importarHorarioOficial(ctx, payload(horarioBase())), "regra")
      expect(outroCurso.message).toBe(
        "A turma 941A Manhã já é do curso EDI, e o horário a traz no curso DS. Confira o curso da página ou o da turma.",
      )
    })
  })

  it("a planilha usa a turma e o curso dela", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "EDI"), turnoId: 1, nome: "915C" })
      const r = await lerPlanilhaDoHorario(ctx, {
        semestreId,
        arquivo: csv("EDI;915c;Manhã;Segunda;1;Desenho;;", "DS;915C;Manhã;Segunda;2;Matemática;;"),
      })
      expect(r.lessons.map((l) => [l.schoolClass, l.courseAcronym])).toEqual([["915C", "EDI"]])
      expect(r.problemas.map((p) => p.problema)).toEqual(["A turma 915C é do curso EDI"])
    })
  })
})
