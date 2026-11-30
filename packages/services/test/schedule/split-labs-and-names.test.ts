/**
 * Turma dividida em dois laboratórios (RF021) e turma cadastrada só com o código: a importação e a
 * planilha modelo tratam as duas como a semente e a modelagem.
 */
import { type Executor, schema } from "@aloca/database"
import { and, eq, inArray, isNull, sql } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { incluirTurma } from "../../src/allocation/classes"
import { pendenciasDoSemestre } from "../../src/allocation/fits"
import { alterarAula } from "../../src/allocation/lessons"
import { laboratoriosDaAula } from "../../src/allocation/room-use"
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

describe("turma dividida em dois laboratórios (RF021)", () => {
  it("vira uma aula só, com os dois laboratórios e uma alocação por sala", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const r = await importarHorarioOficial(ctx, payload(dividida()))
      expect(r).toMatchObject({ novas: 3, pendencias: [] })

      const fisica = await fisicaDa941A(db)
      expect(fisica).toHaveLength(1)
      expect(laboratoriosDaAula(fisica[0].aula.laboratorioNoHorario).sort()).toEqual(["LAB 1-03 (30)", "LAB. 1-04 (30)"])
      const salas = await db
        .select({ codigo: schema.sala.codigo, origem: schema.alocacao.origem })
        .from(schema.alocacao)
        .innerJoin(schema.sala, eq(schema.sala.id, schema.alocacao.salaId))
        .where(eq(schema.alocacao.aulaId, fisica[0].aula.id))
        .orderBy(schema.sala.codigo)
      expect(salas).toEqual([
        { codigo: "BINF-1-03", origem: "horario_oficial" },
        { codigo: "BINF-1-04", origem: "horario_oficial" },
      ])
      const docentes = await db
        .select({ nome: schema.docente.nome })
        .from(schema.disciplinaTurmaDocente)
        .innerJoin(schema.docente, eq(schema.docente.id, schema.disciplinaTurmaDocente.docenteId))
        .where(eq(schema.disciplinaTurmaDocente.disciplinaTurmaId, fisica[0].aula.disciplinaTurmaId))
        .orderBy(schema.docente.nome)
      expect(docentes.map((d) => d.nome)).toEqual(["Ana Ribeiro", "Bruno Leal"])
    })
  })

  it("com um dos laboratórios ocupado, a aula fica só com o outro, e o ocupado vira pendência", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // A 941B já está no LAB 1-03 na terça, 3ª aula.
      const da941B = linha({ schoolClass: "941B", dia: "Terça", order: 3, disciplina: "Química", docente: "Carla Dias", lab: "LAB 1-03 (30)" })
      await importarHorarioOficial(ctx, payload([...horarioBase(), da941B]))
      const r = await importarHorarioOficial(ctx, payload([...dividida(), da941B], { valeAPartirDe: "2026-09-01" }))
      expect(r.mudancas.filter((m) => m.disciplina === "Física").map((m) => m.tipo)).toEqual(["em_conflito"])

      const [fisica] = await fisicaDa941A(db)
      expect(laboratoriosDaAula(fisica.aula.laboratorioNoHorario)).toHaveLength(2)
      const salas = await db
        .select({ codigo: schema.sala.codigo, origem: schema.alocacao.origem })
        .from(schema.alocacao)
        .innerJoin(schema.sala, eq(schema.sala.id, schema.alocacao.salaId))
        .where(eq(schema.alocacao.aulaId, fisica.aula.id))
      // O grupo do LAB. 1-04 fica na sala dele; só o do LAB 1-03, ocupado pela 941B, fica sem sala.
      expect(salas).toEqual([{ codigo: "BINF-1-04", origem: "horario_oficial" }])
      const { itens } = await pendenciasDoSemestre(ctx, { semestreId: await idDe(db, "semestre", "2026.2") })
      expect(itens.find((p) => p.aulaId === fisica.aula.id)).toMatchObject({ tipo: "laboratorio_sem_sala" })
    })
  })

  it("com os dois laboratórios ocupados, a aula fica sem sala", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const outras = [
        linha({ schoolClass: "941B", dia: "Terça", order: 3, disciplina: "Química", docente: "Carla Dias", lab: "LAB 1-03 (30)" }),
        linha({ schoolClass: "941C", dia: "Terça", order: 3, disciplina: "Química", docente: "Carla Dias", lab: "LAB. 1-04 (30)" }),
      ]
      await importarHorarioOficial(ctx, payload([...horarioBase(), ...outras]))
      const r = await importarHorarioOficial(ctx, payload([...dividida(), ...outras], { valeAPartirDe: "2026-09-01" }))
      expect(r.mudancas.filter((m) => m.disciplina === "Física").map((m) => m.tipo)).toEqual(["em_conflito"])
      const [fisica] = await fisicaDa941A(db)
      expect(await db.select().from(schema.alocacao).where(eq(schema.alocacao.aulaId, fisica.aula.id))).toEqual([])
    })
  })

  it("é a mesma aula na reimportação, com os laboratórios em outra ordem", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(dividida()))
      const r = await importarHorarioOficial(ctx, payload(dividida("invertida"), { valeAPartirDe: "2026-09-01" }))
      expect(r).toMatchObject({ mantidas: 3, encerradas: 0, novas: 0, mudancas: [] })
    })
  })

  it("volta na leitura do horário como o PDF a traz: uma linha por laboratório", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(dividida()))
      const { lessons } = await lerHorarioOficial(ctx, { semestre: "2026.2" })
      const fisica = lessons.filter((l) => l.schoolClass === "941A" && l.disciplina === "Física")
      expect(fisica.map((l) => [l.dia, l.order, l.lab]).sort()).toEqual([
        ["Terça", 3, "LAB 1-03 (30)"],
        ["Terça", 3, "LAB. 1-04 (30)"],
      ])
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
