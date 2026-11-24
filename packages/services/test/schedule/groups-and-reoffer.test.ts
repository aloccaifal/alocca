/**
 * Turma dividida em grupos, com disciplinas diferentes na mesma faixa (como Robótica num laboratório e
 * Sistemas de Comunicação no outro, no PDF real), e a turma de reoferta (decisão 14).
 */
import { comAutor, type Executor, schema } from "@aloca/database"
import { and, eq, isNull } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { incluirTurma } from "../../src/allocation/classes"
import { alterarAula, incluirAula } from "../../src/allocation/lessons"
import { importarHorarioOficial } from "../../src/schedule/official-import"
import { recusa, usarBancoDeDemonstracao } from "../support"
import { horarioBase, linha, payload } from "./helpers"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function idDe(db: Executor, tabela: "semestre" | "curso" | "sala", valor: string) {
  const coluna = tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : schema.sala.codigo
  const [l] = await db.select({ id: schema[tabela].id }).from(schema[tabela]).where(eq(coluna, valor))
  return l.id
}

/** As aulas abertas da turma, com as salas de cada uma. */
async function aulasDa(db: Executor, turma: string) {
  const linhas = await db
    .select({ id: schema.aula.id, disciplinaTurmaId: schema.aula.disciplinaTurmaId, disciplina: schema.disciplina.nome, sala: schema.sala.codigo })
    .from(schema.aula)
    .innerJoin(schema.disciplinaTurma, eq(schema.disciplinaTurma.id, schema.aula.disciplinaTurmaId))
    .innerJoin(schema.disciplina, eq(schema.disciplina.id, schema.disciplinaTurma.disciplinaId))
    .innerJoin(schema.turma, eq(schema.turma.id, schema.disciplinaTurma.turmaId))
    .leftJoin(schema.alocacao, and(eq(schema.alocacao.aulaId, schema.aula.id), isNull(schema.alocacao.vigenteAte)))
    .leftJoin(schema.sala, eq(schema.sala.id, schema.alocacao.salaId))
    .where(and(eq(schema.turma.nome, turma), isNull(schema.aula.vigenteAte)))
  return linhas
}

const faixa = async (db: Executor, ordem: number) => {
  const [f] = await db
    .select({ id: schema.faixaHorario.id })
    .from(schema.faixaHorario)
    .where(and(eq(schema.faixaHorario.semestreId, await idDe(db, "semestre", "2026.2")), eq(schema.faixaHorario.turnoId, 1), eq(schema.faixaHorario.ordem, ordem)))
  return f.id
}

/** Na terça, 3ª aula, a 941A se divide: Robótica num laboratório, Sistemas de Comunicação no outro. */
const emGrupos = () => [
  ...horarioBase(),
  linha({ dia: "Terça", order: 3, disciplina: "Robótica", docente: "Ana Lima", lab: "LAB. 1-04 (30)" }),
  linha({ dia: "Terça", order: 3, disciplina: "Sistemas de Comunicação", docente: "Caio Reis", lab: "LAB 1-03 (30)" }),
]

describe("turma dividida em grupos", () => {
  it("cada disciplina da faixa vira uma aula, com o seu laboratório", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const r = await importarHorarioOficial(ctx, payload(emGrupos()))
      expect(r.pendencias).toEqual([])
      const aulas = await aulasDa(db, "941A Manhã")
      expect(aulas.filter((a) => a.disciplina !== "Matemática").map((a) => [a.disciplina, a.sala]).sort()).toEqual([
        ["Física", null],
        ["Robótica", "BINF-1-04"],
        ["Sistemas de Comunicação", "BINF-1-03"],
      ])
    })
  })

  it("sem laboratório, um grupo fica na sala da turma e o outro espera o encaixe", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const turma = await incluirTurma(ctx, { semestreId: await idDe(db, "semestre", "2026.2"), cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome: "941A Manhã" })
      const salaId = await idDe(db, "sala", "BPRI-1-03")
      await comAutor(db, ctx.usuario.id, async (tx) => {
        await tx.update(schema.turma).set({ salaReferenciaId: salaId }).where(eq(schema.turma.id, turma.id))
        await tx.insert(schema.turmaSalaReferencia).values({ turmaId: turma.id, salaId, vigenteDesde: "2026-08-03" })
      })
      await importarHorarioOficial(ctx, payload(emGrupos().map((l) => ({ ...l, lab: null }))))
      const naFaixa = (await aulasDa(db, "941A Manhã")).filter((a) => a.disciplina !== "Matemática")
      expect(naFaixa.filter((a) => a.sala === "BPRI-1-03")).toHaveLength(1)
      expect(naFaixa.filter((a) => a.sala === null)).toHaveLength(2)
    })
  })

  it("à mão, outra disciplina na faixa pede a confirmação; a mesma disciplina, nunca", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const aulas = await aulasDa(db, "941A Manhã")
      const fisica = aulas.find((a) => a.disciplina === "Física")!
      const matematica = aulas.find((a) => a.disciplina === "Matemática")!
      const segunda1 = [await faixa(db, 1)]

      const erro = await recusa(incluirAula(ctx, { disciplinaTurmaId: fisica.disciplinaTurmaId, diaSemana: 1, faixaIds: segunda1 }), "regra")
      expect(erro.message).toContain("confirme a turma dividida")
      await incluirAula(ctx, { disciplinaTurmaId: fisica.disciplinaTurmaId, diaSemana: 1, faixaIds: segunda1, confirmarTurmaDividida: true })
      const mesma = await recusa(
        incluirAula(ctx, { disciplinaTurmaId: matematica.disciplinaTurmaId, diaSemana: 1, faixaIds: segunda1, confirmarTurmaDividida: true }),
        "regra",
      )
      expect(mesma.message).toBe("A turma já tem aula de Matemática na segunda-feira nessa faixa.")
    })
  })

  it("mudar a aula de um grupo sem sair da faixa que já dividia não pede a confirmação de novo", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(emGrupos()))
      const robotica = (await aulasDa(db, "941A Manhã")).find((a) => a.disciplina === "Robótica")!
      // Terça, 3ª aula, ainda com Sistemas de Comunicação: a mesma divisão.
      await alterarAula(ctx, { id: robotica.id, diaSemana: 2, faixaIds: [await faixa(db, 3)] })
      // Para a segunda, 1ª aula, onde está a Matemática: divisão nova, pede a confirmação.
      const nova = (await aulasDa(db, "941A Manhã")).find((a) => a.disciplina === "Robótica")!
      await recusa(alterarAula(ctx, { id: nova.id, diaSemana: 1, faixaIds: [await faixa(db, 1)] }), "regra")
      await alterarAula(ctx, { id: nova.id, diaSemana: 1, faixaIds: [await faixa(db, 1)], confirmarTurmaDividida: true })
    })
  })
})

describe("exceção da turma já dividida", () => {
  it("vale só nas faixas que as duas aulas já dividiam", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const fisica = (await aulasDa(db, "941A Manhã")).find((a) => a.disciplina === "Física")!
      // A Física divide a segunda, 1ª aula, com a Matemática (que ocupa a 1ª e a 2ª).
      const { aula } = await incluirAula(ctx, { disciplinaTurmaId: fisica.disciplinaTurmaId, diaSemana: 1, faixaIds: [await faixa(db, 1)], confirmarTurmaDividida: true })
      // Na mesma faixa, continua sem confirmar.
      const mesma = await alterarAula(ctx, { id: aula.id, diaSemana: 1, faixaIds: [await faixa(db, 1)] })
      // Para a 2ª aula, que as duas nunca dividiram, pede a confirmação.
      const erro = await recusa(alterarAula(ctx, { id: mesma.aula.id, diaSemana: 1, faixaIds: [await faixa(db, 2)] }), "regra")
      expect(erro.message).toContain("confirme a turma dividida")
    })
  })

  it("não vale com a aula que só começa depois que a mudada terminou", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const aulas = await aulasDa(db, "941A Manhã")
      const fisica = aulas.find((a) => a.disciplina === "Física")!
      const matematica = aulas.find((a) => a.disciplina === "Matemática")!
      const quarta1 = [await faixa(db, 1)]
      // A Física de quarta termina em 30/09; a Matemática de quarta só começa em 01/10: nunca dividiram.
      const { aula: a } = await incluirAula(ctx, { disciplinaTurmaId: fisica.disciplinaTurmaId, diaSemana: 3, faixaIds: quarta1 })
      await comAutor(db, ctx.usuario.id, (tx) => tx.update(schema.aula).set({ vigenteAte: "2026-09-30" }).where(eq(schema.aula.id, a.id)))
      await incluirAula(ctx, { disciplinaTurmaId: matematica.disciplinaTurmaId, diaSemana: 3, faixaIds: quarta1, aPartirDe: "2026-10-01" })
      // Mudar a Física recria a aula até o fim do semestre: aí ela dividiria a faixa com a Matemática.
      await recusa(alterarAula(ctx, { id: a.id, diaSemana: 3, faixaIds: quarta1 }), "regra")
    })
  })
})

describe("turma de reoferta (decisão 14)", () => {
  it("a página de reoferta vira turma marcada como reoferta", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload([linha({ schoolClass: "DESENVOLVIMENTO DE SISTEMAS - REOFERTA", turno: "Noite", order: 1, inicio: "18:50", fim: "19:40" })]))
      const [turma] = await db
        .select({ nome: schema.turma.nome, reoferta: schema.turma.reoferta })
        .from(schema.turma)
        .where(eq(schema.turma.nome, "DESENVOLVIMENTO DE SISTEMAS - REOFERTA Noite"))
      expect(turma).toEqual({ nome: "DESENVOLVIMENTO DE SISTEMAS - REOFERTA Noite", reoferta: true })
    })
  })

  it("a turma de reoferta que já existia sem a marca passa a ser marcada", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const turma = await incluirTurma(ctx, {
        semestreId: await idDe(db, "semestre", "2026.2"),
        cursoId: await idDe(db, "curso", "DS"),
        turnoId: 3,
        nome: "DESENVOLVIMENTO DE SISTEMAS - REOFERTA Noite",
      })
      await importarHorarioOficial(ctx, payload([linha({ schoolClass: "DESENVOLVIMENTO DE SISTEMAS - REOFERTA", turno: "Noite", order: 1, inicio: "18:50", fim: "19:40" })]))
      const [depois] = await db.select({ reoferta: schema.turma.reoferta }).from(schema.turma).where(eq(schema.turma.id, turma.id))
      expect(depois.reoferta).toBe(true)
    })
  })
})
