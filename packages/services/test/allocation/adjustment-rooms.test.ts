/**
 * As salas para o ajuste por disciplina, na ordem das sugestões (UC14; RF043; RN15, RN29, RN30).
 */
import { type Executor, schema } from "@aloca/database"
import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import type { Contexto } from "../../src/context"
import { salasParaAjuste } from "../../src/allocation/adjustments"
import { incluirTurma, registrarEstimativa } from "../../src/allocation/classes"
import { registrarUsoFixo } from "../../src/allocation/fixed-uses"
import { incluirAula } from "../../src/allocation/lessons"
import { alocarSalaDeReferencia } from "../../src/allocation/reference-room"
import { alterarDisciplina, incluirDisciplina } from "../../src/allocation/subjects"
import { fixarHoje, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()
fixarHoje()

async function idDe(db: Executor, tabela: "semestre" | "curso" | "sala", valor: string) {
  const coluna = tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : schema.sala.codigo
  const t = schema[tabela]
  const [linha] = await db.select({ id: t.id }).from(t).where(eq(coluna, valor))
  return linha.id
}

async function faixas(db: Executor, semestreId: number, ordens: number[]) {
  const linhas = await db
    .select({ id: schema.faixaHorario.id, ordem: schema.faixaHorario.ordem })
    .from(schema.faixaHorario)
    .where(and(eq(schema.faixaHorario.semestreId, semestreId), eq(schema.faixaHorario.turnoId, 1)))
  return ordens.map((o) => linhas.find((l) => l.ordem === o)!.id)
}

/**
 * Uma turma de DS de manhã no 2026.2 com uma disciplina. Por padrão, as aulas são na segunda
 * (1ª e 2ª) e na quarta (3ª e 4ª).
 */
async function turmaDeDS(ctx: Contexto, db: Executor, nome: string, disciplina: string, alunos: number, dias: [number, number[]][] = [[1, [1, 2]], [3, [3, 4]]]) {
  const semestreId = await idDe(db, "semestre", "2026.2")
  const turma = await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome })
  const detalhe = await incluirDisciplina(ctx, { turmaId: turma.id, nome: disciplina })
  const dt = detalhe.disciplinas[0].id
  for (const [diaSemana, ordens] of dias) await incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana, faixaIds: await faixas(db, semestreId, ordens) })
  await registrarEstimativa(ctx, { modo: "direta", turmaId: turma.id, alunos })
  return { turmaId: turma.id, disciplinaTurmaId: dt }
}

describe("salas para o ajuste por disciplina (RF043)", () => {
  it("RF043: lists the rooms for the subject adjustment in the order of RN29: free in every lesson, block of the course, enough chairs", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // A 941C (DS, bloco de referência BINF) tem 30 alunos; a Matemática dela, 35 (RN15).
      const { turmaId, disciplinaTurmaId } = await turmaDeDS(ctx, db, "941C", "Matemática", 30)
      await alocarSalaDeReferencia(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-04"), confirmarCapacidade: true })
      await alterarDisciplina(ctx, { id: disciplinaTurmaId, nome: "Matemática", quantidadeAlunos: 35 })
      // A 942C ocupa a BINF-1-05 na quarta, 3ª e 4ª aulas: a sala fica livre em só uma das duas aulas.
      const outra = await turmaDeDS(ctx, db, "942C", "Química", 20, [[3, [3, 4]]])
      await alocarSalaDeReferencia(ctx, { turmaId: outra.turmaId, salaId: await idDe(db, "sala", "BINF-1-05"), confirmarCapacidade: true })

      const r = await salasParaAjuste(ctx, { disciplinaTurmaId })
      expect(r).toMatchObject({ quantidadeConsiderada: 35, aulasNaSala: 2, avisos: [] })
      expect(r.sugestoes.map((s) => s.sala.codigo)).toEqual([
        // Livres nas duas aulas e do bloco do curso: a que comporta os 35 vem antes da que não comporta.
        "BINF-T-02",
        "BINF-1-07",
        // Livres nas duas aulas, fora do bloco do curso, que comportam: a capacidade mais perto dos 35 primeiro.
        "BEDI-T-06",
        "BQUI-2-04",
        "BEDI-1-02",
        "BELE-1-02",
        "BELE-T-04",
        "BPRI-1-04",
        "BPRI-1-11",
        "BPRI-1-17",
        "BPRI-1-24",
        "BPRI-2-11",
        "BPRI-2-20",
        "BQUI-1-13",
        "BPRI-2-05",
        "BPRI-T-05",
        // Que não comportam, e depois as de capacidade desconhecida.
        "BPRI-1-07",
        "BPRI-1-21",
        "BPRI-1-03",
        "BPRI-2-17",
        "BQUI-1-08",
        // Do bloco do curso, mas livre em só uma das aulas: vem depois de todas as livres nas duas.
        "BINF-1-05",
      ])
      const motivo = (codigo: string) => r.sugestoes.find((s) => s.sala.codigo === codigo)!.motivo
      expect(motivo("BINF-T-02")).toEqual(["livre em todas as faixas", "do bloco do curso", "cabe 35 em 40 cadeiras"])
      expect(motivo("BINF-1-07")).toEqual(["livre em todas as faixas", "do bloco do curso", "35 alunos para 30 cadeiras"])
      expect(motivo("BEDI-T-06")).toEqual(["livre em todas as faixas", "fora do bloco do curso", "cabe 35 em 36 cadeiras"])
      expect(motivo("BQUI-1-08")).toEqual(["livre em todas as faixas", "fora do bloco do curso", "capacidade desconhecida"])
      expect(motivo("BINF-1-05")).toEqual(["livre em 1 de 2 aulas", "do bloco do curso", "cabe 35 em 40 cadeiras"])

      // A ordem inteira segue os critérios, um depois do outro (RN29).
      const chave = (s: (typeof r.sugestoes)[number]) => [Number(s.livres !== s.total), Number(!s.doBloco), Number(!s.cabe)]
      for (let i = 1; i < r.sugestoes.length; i++) {
        const [a, b] = [chave(r.sugestoes[i - 1]), chave(r.sugestoes[i])]
        const primeiraDiferenca = a.findIndex((x, k) => x !== b[k])
        if (primeiraDiferenca >= 0) expect(a[primeiraDiferenca]).toBeLessThan(b[primeiraDiferenca])
      }
      // Só convencionais; as que não podem ser sugeridas ficam à parte, com o impedimento (RN30).
      expect([...r.sugestoes, ...r.foraDasSugestoes].every((s) => s.sala.tipo === "convencional")).toBe(true)
      expect(r.foraDasSugestoes).toEqual([])
    })
  })

  it("RF043: leaves out of the suggestions the room with a fixed use in the shift of the lessons (RN30)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // Física no contraturno, quinta à tarde; a BPRI-1-17 passa a ter a Monitoria de Física à tarde.
      const semestreId = await idDe(db, "semestre", "2026.2")
      await registrarUsoFixo(ctx, { semestreId, salaId: await idDe(db, "sala", "BPRI-1-17"), turnoId: 2, atividade: "Monitoria de Física" })
      const turma = await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome: "943C" })
      const dt = (await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Física" })).disciplinas[0].id
      const [tarde] = await db
        .select({ id: schema.faixaHorario.id })
        .from(schema.faixaHorario)
        .where(and(eq(schema.faixaHorario.semestreId, semestreId), eq(schema.faixaHorario.turnoId, 2), eq(schema.faixaHorario.ordem, 1)))
      await incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana: 4, faixaIds: [tarde.id] })

      const r = await salasParaAjuste(ctx, { disciplinaTurmaId: dt })
      // O uso fixo é do turno das aulas, a tarde, e não do turno da turma.
      expect(r.sugestoes.some((s) => s.sala.codigo === "BPRI-1-17")).toBe(false)
      expect(r.foraDasSugestoes.find((s) => s.sala.codigo === "BPRI-1-17")?.impedimentos).toEqual([
        "uso fixo no turno: Monitoria de Física",
        "sem nenhuma faixa de horário livre",
      ])
    })
  })
})
