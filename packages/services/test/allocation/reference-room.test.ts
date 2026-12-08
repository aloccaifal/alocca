import { capacidadeDasSalas, comAutor, type Executor, schema } from "@aloca/database"
import { and, asc, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import type { Contexto } from "../../src/context"
import { ajustarSalaDaDisciplina, previaDoAjuste } from "../../src/allocation/adjustments"
import { detalharTurma, incluirTurma, listarTurmas, registrarEstimativa } from "../../src/allocation/classes"
import { aulasSemSala, encaixarAula, pendenciasDoSemestre, salasParaEncaixe, soltarAula } from "../../src/allocation/fits"
import { registrarUsoFixo } from "../../src/allocation/fixed-uses"
import { alterarAula, incluirAula } from "../../src/allocation/lessons"
import {
  alocarSalaDeReferencia,
  previaDaAlocacao,
  previaDaTroca,
  sugestoesDeSala,
  trocarSalaAPartirDe,
} from "../../src/allocation/reference-room"
import { alterarDisciplina, incluirDisciplina } from "../../src/allocation/subjects"
import { agendaDoDia } from "../../src/availability/agenda"
import { herdarDoSemestreAnterior, previaDaHeranca } from "../../src/semesters/inheritance"
import { incluirSemestre } from "../../src/semesters/semesters"
import { recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function idDe(db: Executor, tabela: "semestre" | "curso" | "sala", valor: string) {
  const coluna = tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : schema.sala.codigo
  const t = schema[tabela]
  const [linha] = await db.select({ id: t.id }).from(t).where(eq(coluna, valor))
  return linha.id
}

async function faixas(db: Executor, semestreId: number, turnoId: number, ordens: number[]) {
  const linhas = await db
    .select({ id: schema.faixaHorario.id, ordem: schema.faixaHorario.ordem })
    .from(schema.faixaHorario)
    .where(and(eq(schema.faixaHorario.semestreId, semestreId), eq(schema.faixaHorario.turnoId, turnoId)))
  return ordens.map((o) => linhas.find((l) => l.ordem === o)!.id)
}

/**
 * Uma turma de DS de manhã com Matemática (segunda, 1ª e 2ª; terça, 3ª e 4ª),
 * Educação Física (quarta, 1ª, fora da sala) e Física no contraturno (quinta à tarde, 1ª).
 */
async function turmaComAulas(ctx: Contexto, db: Executor, nome: string, semestre = "2026.2") {
  const semestreId = await idDe(db, "semestre", semestre)
  const turma = await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome })
  let detalhe = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Matemática" })
  detalhe = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Educação Física" })
  detalhe = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Física" })
  const dt = (n: string) => detalhe.disciplinas.find((d) => d.disciplina.nome === n)!.id
  await incluirAula(ctx, { disciplinaTurmaId: dt("Matemática"), diaSemana: 1, faixaIds: await faixas(db, semestreId, 1, [1, 2]) })
  await incluirAula(ctx, { disciplinaTurmaId: dt("Matemática"), diaSemana: 2, faixaIds: await faixas(db, semestreId, 1, [3, 4]) })
  await incluirAula(ctx, { disciplinaTurmaId: dt("Educação Física"), diaSemana: 3, faixaIds: await faixas(db, semestreId, 1, [1]) })
  await incluirAula(ctx, { disciplinaTurmaId: dt("Física"), diaSemana: 4, faixaIds: await faixas(db, semestreId, 2, [1]) })
  return { turmaId: turma.id, semestreId, matematica: dt("Matemática"), fisica: dt("Física") }
}

async function alocacoesDa(db: Executor, turmaId: number) {
  return db
    .select({ aulaId: schema.alocacao.aulaId, sala: schema.sala.codigo, origem: schema.alocacao.origem, de: schema.alocacao.vigenteDesde, ate: schema.alocacao.vigenteAte })
    .from(schema.alocacao)
    .innerJoin(schema.sala, eq(schema.sala.id, schema.alocacao.salaId))
    .innerJoin(schema.aula, eq(schema.aula.id, schema.alocacao.aulaId))
    .innerJoin(schema.disciplinaTurma, eq(schema.disciplinaTurma.id, schema.aula.disciplinaTurmaId))
    .where(eq(schema.disciplinaTurma.turmaId, turmaId))
    .orderBy(asc(schema.alocacao.aulaId), asc(schema.alocacao.vigenteDesde))
}

describe("sugestões de sala (UC11; RF043 a RF047; RN29, RN30)", () => {
  it("suggests free conventional rooms for the lessons that use the room of reference", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, semestreId } = await turmaComAulas(ctx, db, "931C")
      await registrarUsoFixo(ctx, { semestreId, salaId: await idDe(db, "sala", "BPRI-1-07"), turnoId: 1, atividade: "Monitoria" })
      const s = await sugestoesDeSala(ctx, { turmaId })
      expect(s.aulasNaSala).toBe(2)
      expect(s.quantidadeConsiderada).toBeNull()
      expect(s.sugestoes.length).toBeGreaterThan(0)
      expect(s.sugestoes.every((x) => x.sala.tipo === "convencional" && x.impedimentos.length === 0)).toBe(true)
      expect(s.sugestoes[0]).toMatchObject({ livres: 2, total: 2 })
      expect(s.sugestoes[0].motivo[0]).toBe("livre em todas as faixas")
      const comUso = s.foraDasSugestoes.find((x) => x.sala.codigo === "BPRI-1-07")!
      // O uso fixo ocupa o turno inteiro: a sala também fica sem nenhuma faixa livre.
      expect(comUso.impedimentos).toEqual(["uso fixo no turno: Monitoria", "sem nenhuma faixa de horário livre"])
    })
  })

  it("RF007: o curso sem bloco de referência dá as sugestões com o aviso de bloco não informado", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, semestreId } = await turmaComAulas(ctx, db, "931C")
      const comBloco = await sugestoesDeSala(ctx, { turmaId })
      expect(comBloco.avisos).toEqual([])
      expect(comBloco.sugestoes.some((x) => x.motivo[1] === "do bloco do curso")).toBe(true)

      await db.update(schema.curso).set({ blocoReferenciaId: null }).where(eq(schema.curso.sigla, "DS"))
      const semBloco = await sugestoesDeSala(ctx, { turmaId })
      expect(semBloco.avisos).toEqual([
        "O curso Desenvolvimento de Sistemas não tem bloco de referência: a ordem das salas não considera o bloco. Informe o bloco de referência em Cadastros, na aba Cursos.",
      ])
      // Nenhuma sala aparece como fora do bloco: o bloco é que não foi informado.
      const motivos = [...semBloco.sugestoes, ...semBloco.foraDasSugestoes].map((x) => x.motivo[1])
      expect(new Set(motivos)).toEqual(new Set(["bloco de referência do curso não informado"]))

      // O encaixe também ordena pelo bloco do curso, e avisa do mesmo jeito.
      const { itens } = await aulasSemSala(ctx, { semestreId })
      const fisica = itens.find((a) => a.turma.id === turmaId && a.aula.disciplina === "Física")!
      expect((await salasParaEncaixe(ctx, { aulaId: fisica.aula.id })).avisos).toEqual(semBloco.avisos)
    })
  })

  it("filters by working inspection items and capacity, and says which subject sets the peak (RF036, RF045)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, matematica } = await turmaComAulas(ctx, db, "931C")
      await registrarEstimativa(ctx, { modo: "direta", turmaId, alunos: 30 })
      await alterarDisciplina(ctx, { id: matematica, nome: "Matemática", quantidadeAlunos: 35 })
      const s = await sugestoesDeSala(ctx, { turmaId, filtros: { itens: ["Projetor"], capacidadeMinima: 35 } })
      expect(s).toMatchObject({ quantidadeConsiderada: 35, picoDefinidoPor: "Matemática" })
      expect(s.sugestoes.every((x) => !x.defeitos.includes("Projetor") && (x.sala.capacidade ?? 0) >= 35)).toBe(true)
    })
  })
})

describe("sala de referência (UC12, UC13; RF038, RF049, RF050; RN19, RN24, RN25)", () => {
  it("previews and asks for confirmation when the quantity is unknown, then gives the room to each lesson", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId } = await turmaComAulas(ctx, db, "931C")
      const salaId = await idDe(db, "sala", "BPRI-1-03")
      const previa = await previaDaAlocacao(ctx, { turmaId, salaId })
      expect(previa).toMatchObject({ desde: "2026-08-03", precisaConfirmar: true, capacidade: { situacao: "desconhecida" }, semSala: [] })
      expect(previa.recebem.map((a) => a.quando)).toEqual(["segunda-feira, 1ª e 2ª aulas da manhã", "terça-feira, 3ª e 4ª aulas da manhã"])

      const erro = await recusa(alocarSalaDeReferencia(ctx, { turmaId, salaId }), "regra")
      expect(erro.regra).toBe("RN25")
      const { turma, semSala } = await alocarSalaDeReferencia(ctx, { turmaId, salaId, confirmarCapacidade: true })
      expect(semSala).toEqual([])
      expect(turma.salaReferencia?.codigo).toBe("BPRI-1-03")
      const aulas = turma.disciplinas.flatMap((d) => d.aulas.map((a) => ({ d: d.disciplina.nome, ...a })))
      expect(aulas.filter((a) => a.d === "Matemática").every((a) => a.sala?.origem === "sala_referencia")).toBe(true)
      expect(aulas.find((a) => a.d === "Educação Física")!.sala).toBeNull()
      expect(aulas.find((a) => a.d === "Física")!.sala).toBeNull()
    })
  })

  it("leaves without a room the lessons whose slot the room already has (RN24) and lists them as pending", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const outra = await turmaComAulas(ctx, db, "931C")
      const salaId = await idDe(db, "sala", "BPRI-1-03")
      await alocarSalaDeReferencia(ctx, { turmaId: outra.turmaId, salaId, confirmarCapacidade: true })
      const { turmaId } = await turmaComAulas(ctx, db, "932C")
      const previa = await previaDaAlocacao(ctx, { turmaId, salaId })
      expect(previa.recebem).toEqual([])
      expect(previa.semSala).toHaveLength(2)
      expect(previa.semSala[0].conflitos[0]).toMatchObject({ tipo: "aula" })
      const { semSala } = await alocarSalaDeReferencia(ctx, { turmaId, salaId, confirmarCapacidade: true })
      expect(semSala).toHaveLength(2)
      const { itens } = await pendenciasDoSemestre(ctx, { semestreId: outra.semestreId })
      expect(itens.filter((p) => p.turma.nome === "932C" && p.tipo === "aula_sem_sala")).toHaveLength(3)
    })
  })

  it("swaps the room from a date: the old room stays before it (RF086, RN23)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId } = await turmaComAulas(ctx, db, "931C")
      await alocarSalaDeReferencia(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-03"), confirmarCapacidade: true })
      const nova = await idDe(db, "sala", "BPRI-1-04")
      const previa = await previaDaTroca(ctx, { turmaId, salaId: nova, aPartirDe: "2026-09-01" })
      expect(previa).toMatchObject({ desde: "2026-09-01", salaAnterior: { codigo: "BPRI-1-03" } })
      await trocarSalaAPartirDe(ctx, { turmaId, salaId: nova, aPartirDe: "2026-09-01", confirmarCapacidade: true })
      const alocacoes = await alocacoesDa(db, turmaId)
      const primeira = alocacoes.filter((a) => a.aulaId === alocacoes[0].aulaId)
      expect(primeira.map((a) => [a.sala, a.de, a.ate])).toEqual([
        ["BPRI-1-03", "2026-08-03", "2026-08-31"],
        ["BPRI-1-04", "2026-09-01", null],
      ])
    })
  })

  it("keeps an adjusted subject where it is when the class swaps rooms (RF041, RF042, RN20)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, matematica } = await turmaComAulas(ctx, db, "931C")
      await registrarEstimativa(ctx, { modo: "direta", turmaId, alunos: 20 })
      await alocarSalaDeReferencia(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-03"), confirmarCapacidade: true })
      const ajuste = await previaDoAjuste(ctx, { disciplinaTurmaId: matematica, salaId: await idDe(db, "sala", "BPRI-1-11") })
      expect(ajuste.recebem).toHaveLength(2)
      await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: matematica, salaId: await idDe(db, "sala", "BPRI-1-11"), confirmarCapacidade: true })
      const troca = await previaDaTroca(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-04"), aPartirDe: "2026-09-01" })
      expect(troca.mantidas.map((m) => [m.disciplina, m.sala, m.origem])).toEqual([
        ["Matemática", "BPRI-1-11", "ajuste_disciplina"],
        ["Matemática", "BPRI-1-11", "ajuste_disciplina"],
      ])
      const volta = await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: matematica, salaId: null })
      const mat = volta.turma.disciplinas.find((d) => d.disciplina.nome === "Matemática")!
      expect(mat.aulas.every((a) => a.sala?.codigo === "BPRI-1-03" && a.sala.origem === "sala_referencia")).toBe(true)
    })
  })

  it("gives the same room to the class of the same name in the second semester of the academic year (RN22)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const primeiro = await incluirSemestre(ctx, { codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-09" })
      await incluirSemestre(ctx, { codigo: "2027.2", inicio: "2027-08-02", fim: "2027-12-17", parId: primeiro.id })
      const noPrimeiro = await turmaComAulas(ctx, db, "941C", "2027.1")
      const noSegundo = await turmaComAulas(ctx, db, "941C", "2027.2")
      const { tambemEm } = await alocarSalaDeReferencia(ctx, { turmaId: noPrimeiro.turmaId, salaId: await idDe(db, "sala", "BPRI-1-03"), confirmarCapacidade: true })
      expect(tambemEm).toMatchObject({ turma: "941C", semestre: "2027.2" })
      expect((await detalharTurma(ctx, { id: noSegundo.turmaId })).salaReferencia?.codigo).toBe("BPRI-1-03")
    })
  })
})

describe("encaixe (UC15, RF053)", () => {
  it("lists lessons without a room, suggests free rooms, fits and releases a lesson", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, semestreId } = await turmaComAulas(ctx, db, "931C")
      const { itens } = await aulasSemSala(ctx, { semestreId })
      const fisica = itens.find((a) => a.turma.id === turmaId && a.aula.disciplina === "Física")!
      expect(fisica.motivo).toBe("contraturno")
      expect(itens.find((a) => a.turma.id === turmaId && a.aula.disciplina === "Matemática")!.motivo).toBe("turma_sem_sala")

      const { salas } = await salasParaEncaixe(ctx, { aulaId: fisica.aula.id })
      expect(salas.length).toBeGreaterThan(0)
      expect(salas.every((s) => s.livres === s.total && s.sala.tipo === "convencional")).toBe(true)
      const { aula } = await encaixarAula(ctx, { aulaId: fisica.aula.id, salaId: salas[0].sala.id, confirmarCapacidade: true })
      expect(aula.sala).toMatchObject({ codigo: salas[0].sala.codigo, origem: "encaixe" })
      expect((await recusa(encaixarAula(ctx, { aulaId: fisica.aula.id, salaId: salas[1].sala.id, confirmarCapacidade: true }), "regra")).message).toContain(
        "já tem sala",
      )
      expect((await soltarAula(ctx, { aulaId: fisica.aula.id })).aula.sala).toBeNull()
    })
  })

  it("lists the fitted lessons too, with their room, only when asked", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, semestreId } = await turmaComAulas(ctx, db, "931C")
      const fisica = (await aulasSemSala(ctx, { semestreId })).itens.find((a) => a.turma.id === turmaId && a.aula.disciplina === "Física")!
      expect(fisica.encaixadaNa).toBeNull()
      const { salas } = await salasParaEncaixe(ctx, { aulaId: fisica.aula.id })
      await encaixarAula(ctx, { aulaId: fisica.aula.id, salaId: salas[0].sala.id, confirmarCapacidade: true })

      // Sem pedir, a aula encaixada já não é "sem sala".
      expect((await aulasSemSala(ctx, { semestreId })).itens.some((a) => a.aula.id === fisica.aula.id)).toBe(false)
      const todas = (await aulasSemSala(ctx, { semestreId, incluirEncaixadas: true })).itens
      expect(todas.find((a) => a.aula.id === fisica.aula.id)?.encaixadaNa).toMatchObject({ id: salas[0].sala.id, codigo: salas[0].sala.codigo })
      // A pendência do semestre continua contando só as sem sala.
      const pendencias = (await pendenciasDoSemestre(ctx, { semestreId })).itens
      expect(pendencias.some((p) => p.aulaId === fisica.aula.id)).toBe(false)
    })
  })

  it("RF048: refuses a room already in use in the lesson's slot, saying the class, subject, day and slot of the use (RN31)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const outra = await turmaComAulas(ctx, db, "931C")
      const { itens } = await aulasSemSala(ctx, { semestreId: outra.semestreId })
      const fisica = itens.find((a) => a.turma.id === outra.turmaId && a.aula.disciplina === "Física")!
      const sala = await idDe(db, "sala", "BPRI-1-03")
      await encaixarAula(ctx, { aulaId: fisica.aula.id, salaId: sala, confirmarCapacidade: true })
      const segunda = await turmaComAulas(ctx, db, "932C")
      const fisica2 = (await aulasSemSala(ctx, { semestreId: outra.semestreId })).itens.find(
        (a) => a.turma.id === segunda.turmaId && a.aula.disciplina === "Física",
      )!
      const erro = await recusa(encaixarAula(ctx, { aulaId: fisica2.aula.id, salaId: sala, confirmarCapacidade: true }), "conflito")
      expect(erro.regra).toBe("RN31")
      // As datas que sobram no semestre dependem de hoje; o uso que impede, não.
      expect(erro.message).toMatch(
        /^A BPRI-1-03 já tem uso em \d+ datas? dessa aula \(RN31\): 931C · Física, quinta-feira, 1ª aula da tarde\. Escolha outra sala\.$/,
      )
    })
  })
})

describe("pendências (UC19)", () => {
  it("lists classes without a room, without estimate and lessons without a room in the working semester", async () => {
    const { itens } = await emTransacao(async (db) => pendenciasDoSemestre(await contextoDe(db, "joana.prado"), { semestreId: await idDe(db, "semestre", "2026.1") }))
    const semSala = itens.filter((p) => p.tipo === "turma_sem_sala").map((p) => p.turma.nome)
    expect(semSala).toEqual(expect.arrayContaining(["911C", "913C"]))
    expect(itens.some((p) => p.tipo === "aula_sem_sala")).toBe(true)
    expect(new Set(itens.map((p) => p.tipo)).size).toBeGreaterThan(1)
  })
})

describe("herança das salas de referência (RN22, RN27)", () => {
  it("brings the room of the same-name class from the first semester of the academic year", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const destino = await idDe(db, "semestre", "2026.2")
      const nova = await turmaComAulas(ctx, db, "912C")
      const previa = await previaDaHeranca(ctx, { semestreId: destino })
      const registro = previa.registros.find((r) => r.grupo === "salas_de_referencia" && r.descricao.startsWith("912C"))!
      expect(registro).toMatchObject({ descricao: "912C · Manhã → BPRI-1-24", motivo: null })
      expect(previa.registros.find((r) => r.grupo === "salas_de_referencia" && r.descricao.startsWith("211C"))!.motivo).toBe(
        "A turma ainda não está no novo semestre. Importe o horário antes.",
      )
      // A turma nova ainda não tem quantidade: a escolha com o aviso à vista é a confirmação (RN25).
      expect(registro.aviso).not.toBeNull()
      const resultado = await herdarDoSemestreAnterior(ctx, {
        semestreId: destino,
        escolhidos: [registro.chave],
        avisosVistos: { [registro.chave]: registro.aviso! },
      })
      expect(resultado.gravados.salas_de_referencia).toBe(1)
      const turma = await detalharTurma(ctx, { id: nova.turmaId })
      expect(turma.salaReferencia?.codigo).toBe("BPRI-1-24")
      expect(turma.disciplinas.find((d) => d.disciplina.nome === "Matemática")!.aulas.every((a) => a.sala?.codigo === "BPRI-1-24")).toBe(true)
      expect((await listarTurmas(ctx, { semestreId: destino })).itens.find((t) => t.nome === "912C")!.situacao).not.toBe("sem_sala")

    })
  })

  it("checks the fixed uses in the shift of the class in the new semester", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const destino = await idDe(db, "semestre", "2026.2")
      // A 912C da manhã no 2026.1 vai para a tarde no 2026.2; o uso fixo da manhã não a impede.
      await incluirTurma(ctx, { semestreId: destino, cursoId: await idDe(db, "curso", "DS"), turnoId: 2, nome: "912C" })
      await registrarUsoFixo(ctx, { semestreId: destino, salaId: await idDe(db, "sala", "BPRI-1-24"), turnoId: 1, atividade: "Monitoria" })
      const previa = await previaDaHeranca(ctx, { semestreId: destino })
      const registro = previa.registros.find((r) => r.grupo === "salas_de_referencia" && r.descricao.startsWith("912C"))!
      expect(registro).toMatchObject({ descricao: "912C · Tarde → BPRI-1-24", motivo: null })
    })
  })

  it("warns in the preview when the class of the new semester may not fit the inherited room (RN25)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const destino = await idDe(db, "semestre", "2026.2")
      const nova = await turmaComAulas(ctx, db, "912C")
      const [{ capacidade }] = await capacidadeDasSalas(db, [await idDe(db, "sala", "BPRI-1-24")])
      expect(capacidade).not.toBeNull()
      const registro = async () =>
        (await previaDaHeranca(ctx, { semestreId: destino })).registros.find((r) => r.grupo === "salas_de_referencia" && r.descricao.startsWith("912C"))!

      expect((await registro()).aviso).toBe("A 912C ainda não tem quantidade de alunos: confira se ela cabe na BPRI-1-24 (RN25).")
      await registrarEstimativa(ctx, { modo: "direta", turmaId: nova.turmaId, alunos: capacidade! + 5 })
      expect(await registro()).toMatchObject({ motivo: null, aviso: `São ${capacidade! + 5} alunos da 912C para ${capacidade} cadeiras na BPRI-1-24 (RN25).` })
      await registrarEstimativa(ctx, { modo: "direta", turmaId: nova.turmaId, alunos: 1 })
      expect((await registro()).aviso).toBeNull()
    })
  })

  it("leaves out an inherited room whose capacity warning changed after the preview (RN25)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const destino = await idDe(db, "semestre", "2026.2")
      const nova = await turmaComAulas(ctx, db, "912C")
      const [{ capacidade }] = await capacidadeDasSalas(db, [await idDe(db, "sala", "BPRI-1-24")])
      const visto = (await previaDaHeranca(ctx, { semestreId: destino })).registros.find(
        (r) => r.grupo === "salas_de_referencia" && r.descricao.startsWith("912C"),
      )!
      // Depois da prévia, a turma passa da capacidade da sala: o aviso que o servidor viu não vale mais.
      await registrarEstimativa(ctx, { modo: "direta", turmaId: nova.turmaId, alunos: capacidade! + 5 })
      const resultado = await herdarDoSemestreAnterior(ctx, {
        semestreId: destino,
        escolhidos: [visto.chave],
        avisosVistos: { [visto.chave]: visto.aviso! },
      })
      expect(resultado.gravados.salas_de_referencia).toBe(0)
      expect(resultado.recusas).toContainEqual({
        descricao: visto.descricao,
        motivo: `A prévia não mostrou este aviso: São ${capacidade! + 5} alunos da 912C para ${capacidade} cadeiras na BPRI-1-24 (RN25). A sala não entrou: aloque-a na turma pela alocação, se ainda valer.`,
      })
      expect((await detalharTurma(ctx, { id: nova.turmaId })).salaReferencia).toBeNull()
    })
  })

  it("lets a fixed use in the same room and shift in when the room of reference chosen before it has a warning not seen (RN25)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const destino = await idDe(db, "semestre", "2026.2")
      const sala = await idDe(db, "sala", "BPRI-1-24")
      // A 912C vai para a tarde no 2026.2, o turno de um uso fixo da mesma sala no 2026.1.
      const nova = await incluirTurma(ctx, { semestreId: destino, cursoId: await idDe(db, "curso", "DS"), turnoId: 2, nome: "912C" })
      await comAutor(db, ctx.usuario.id, async (tx) => {
        await tx.insert(schema.usoFixo).values({ semestreId: await idDe(tx, "semestre", "2026.1"), salaId: sala, turnoId: 2, atividade: "Monitoria" })
      })
      const previa = await previaDaHeranca(ctx, { semestreId: destino })
      const referencia = previa.registros.find((r) => r.grupo === "salas_de_referencia" && r.descricao.startsWith("912C"))!
      const fixo = previa.registros.find((r) => r.grupo === "usos_fixos" && r.descricao === "BPRI-1-24 · Tarde · Monitoria")!
      expect([referencia.motivo, fixo.motivo]).toEqual([null, null])

      // Depois da prévia, o aviso da sala de referência muda: ela fica de fora sem tirar o lugar do uso fixo.
      const [{ capacidade }] = await capacidadeDasSalas(db, [sala])
      await registrarEstimativa(ctx, { modo: "direta", turmaId: nova.id, alunos: capacidade! + 5 })
      const resultado = await herdarDoSemestreAnterior(ctx, {
        semestreId: destino,
        escolhidos: [referencia.chave, fixo.chave],
        avisosVistos: { [referencia.chave]: referencia.aviso! },
      })
      expect(resultado.gravados).toMatchObject({ salas_de_referencia: 0, usos_fixos: 1 })
      expect(resultado.recusas).toEqual([
        {
          descricao: referencia.descricao,
          motivo: `A prévia não mostrou este aviso: São ${capacidade! + 5} alunos da 912C para ${capacidade} cadeiras na BPRI-1-24 (RN25). A sala não entrou: aloque-a na turma pela alocação, se ainda valer.`,
        },
      ])
    })
  })
})

describe("vigência da sala de referência (RF086, RN23)", () => {
  it("gives a lesson added after a future swap the old room before the swap and the new one from it", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, semestreId, matematica } = await turmaComAulas(ctx, db, "931C")
      await alocarSalaDeReferencia(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-03"), confirmarCapacidade: true })
      await trocarSalaAPartirDe(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-04"), aPartirDe: "2026-09-01", confirmarCapacidade: true })
      const { aula, motivoSemSala } = await incluirAula(ctx, { disciplinaTurmaId: matematica, diaSemana: 5, faixaIds: await faixas(db, semestreId, 1, [1]) })
      expect(motivoSemSala).toBeNull()
      const daAula = (await alocacoesDa(db, turmaId)).filter((a) => a.aulaId === aula.id)
      expect(daAula.map((a) => [a.sala, a.origem, a.de, a.ate])).toEqual([
        ["BPRI-1-03", "sala_referencia", "2026-08-03", "2026-08-31"],
        ["BPRI-1-04", "sala_referencia", "2026-09-01", null],
      ])
    })
  })

  it("stops the new room of reference the day before a later adjustment, without two rooms at once", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, matematica } = await turmaComAulas(ctx, db, "931C")
      await alocarSalaDeReferencia(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-03"), confirmarCapacidade: true })
      const ajustada = await idDe(db, "sala", "BPRI-1-11")
      await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: matematica, salaId: ajustada, aPartirDe: "2026-10-01", confirmarCapacidade: true })
      await trocarSalaAPartirDe(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-04"), aPartirDe: "2026-09-01", confirmarCapacidade: true })
      const alocacoes = await alocacoesDa(db, turmaId)
      const primeira = alocacoes.filter((a) => a.aulaId === alocacoes[0].aulaId)
      expect(primeira.map((a) => [a.sala, a.origem, a.de, a.ate])).toEqual([
        ["BPRI-1-03", "sala_referencia", "2026-08-03", "2026-08-31"],
        ["BPRI-1-04", "sala_referencia", "2026-09-01", "2026-09-30"],
        ["BPRI-1-11", "ajuste_disciplina", "2026-10-01", null],
      ])
    })
  })
})

describe("ajuste e volta às salas da turma (UC14; RN20, RN21, RN23)", () => {
  it("RF086: the adjustment from a date leaves the old room on the grid before it and puts the new one from it", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, matematica } = await turmaComAulas(ctx, db, "931C")
      await alocarSalaDeReferencia(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-03"), confirmarCapacidade: true })
      // Sem data, a prévia diz a primeira em que o ajuste pode valer: é o padrão e o mínimo da tela.
      const ajustada = await idDe(db, "sala", "BPRI-1-11")
      expect((await previaDoAjuste(ctx, { disciplinaTurmaId: matematica, salaId: ajustada })).desde).toBe("2026-08-03")

      // Ajuste a partir de sábado, 15/08: Matemática é às segundas.
      await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: matematica, salaId: ajustada, aPartirDe: "2026-08-15", confirmarCapacidade: true })
      const leitor = await contextoDe(db, "joana.prado")
      const salasDaMatematica = async (data: string) =>
        (await agendaDoDia(leitor, { data, turmaId })).salas
          .filter((l) => l.celulas.some((c) => c.usos.some((u) => u.tipo === "aula" && u.disciplina === "Matemática")))
          .map((l) => l.sala.codigo)
      expect(await salasDaMatematica("2026-08-10")).toEqual(["BPRI-1-03"])
      expect(await salasDaMatematica("2026-08-17")).toEqual(["BPRI-1-11"])
    })
  })

  it("goes back to the class's rooms from a date before the adjustment, and refuses it without an adjustment", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, matematica } = await turmaComAulas(ctx, db, "931C")
      await alocarSalaDeReferencia(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-03"), confirmarCapacidade: true })
      const semAjuste = await recusa(ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: matematica, salaId: null }), "regra")
      expect(semAjuste.message).toBe("A disciplina não tem ajuste de sala a partir dessa data.")

      const ajustada = await idDe(db, "sala", "BPRI-1-11")
      await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: matematica, salaId: ajustada, aPartirDe: "2026-10-01", confirmarCapacidade: true })
      await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: matematica, salaId: null, aPartirDe: "2026-09-01" })
      const alocacoes = await alocacoesDa(db, turmaId)
      const primeira = alocacoes.filter((a) => a.aulaId === alocacoes[0].aulaId)
      expect(primeira.map((a) => [a.sala, a.origem, a.de, a.ate])).toEqual([
        ["BPRI-1-03", "sala_referencia", "2026-08-03", "2026-08-31"],
        ["BPRI-1-03", "sala_referencia", "2026-09-01", null],
      ])
    })
  })

  it("previews the way back with the lab of each lab lesson (RN21)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      const turma = await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome: "931C" })
      const dt = (await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Informática" })).disciplinas[0].id
      const teorica = await incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana: 1, faixaIds: await faixas(db, semestreId, 1, [1]) })
      await incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana: 2, faixaIds: await faixas(db, semestreId, 1, [2]), laboratorioNoHorario: "LAB. 1-02 (40)" })
      await alocarSalaDeReferencia(ctx, { turmaId: turma.id, salaId: await idDe(db, "sala", "BPRI-1-03"), confirmarCapacidade: true })
      await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: dt, salaId: await idDe(db, "sala", "BPRI-1-11"), confirmarCapacidade: true })

      const volta = await previaDoAjuste(ctx, { disciplinaTurmaId: dt, salaId: null })
      expect(volta.recebem.map((a) => a.id)).toEqual([teorica.aula.id])
      expect(volta.mantidas).toMatchObject([{ sala: "BINF-1-02", origem: "horario_oficial" }])
      expect(volta.semSala).toEqual([])
    })
  })

  it("previews the dates before the first room of reference as without a room, like the write", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, matematica } = await turmaComAulas(ctx, db, "931C")
      // A turma só tem sala de referência a partir de 1º/10.
      await trocarSalaAPartirDe(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-03"), aPartirDe: "2026-10-01", confirmarCapacidade: true })
      await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: matematica, salaId: await idDe(db, "sala", "BPRI-1-11"), aPartirDe: "2026-09-01", confirmarCapacidade: true })

      const volta = await previaDoAjuste(ctx, { disciplinaTurmaId: matematica, salaId: null, aPartirDe: "2026-09-01" })
      expect(volta.recebem).toEqual([])
      expect(volta.semSala).toHaveLength(2)
      expect(volta.avisos).toContain("A turma não tem sala de referência nessas datas: as aulas ficam sem sala.")
      const gravada = await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: matematica, salaId: null, aPartirDe: "2026-09-01" })
      expect(gravada.semSala).toHaveLength(2)
    })
  })
})

describe("trechos de uma aula com ajuste que acaba (RN20, RN23)", () => {
  /** Matemática na BPRI-1-03 até 31/08, ajustada para a BPRI-1-11 em setembro e de volta à BPRI-1-03 em 1º/10. */
  async function comAjusteDeSetembro(ctx: Contexto, db: Executor) {
    const turma = await turmaComAulas(ctx, db, "931C")
    await alocarSalaDeReferencia(ctx, { turmaId: turma.turmaId, salaId: await idDe(db, "sala", "BPRI-1-03"), confirmarCapacidade: true })
    await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: turma.matematica, salaId: await idDe(db, "sala", "BPRI-1-11"), aPartirDe: "2026-09-01", confirmarCapacidade: true })
    await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: turma.matematica, salaId: null, aPartirDe: "2026-10-01" })
    const alocacoes = await alocacoesDa(db, turma.turmaId)
    return { ...turma, aulaId: alocacoes[0].aulaId }
  }

  it("gives the new room of reference after the adjustment ends, when the class swaps rooms", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, aulaId } = await comAjusteDeSetembro(ctx, db)
      const troca = await previaDaTroca(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-04"), aPartirDe: "2026-09-15" })
      expect(troca.mantidas.map((m) => [m.disciplina, m.sala])).toEqual([
        ["Matemática", "BPRI-1-11"],
        ["Matemática", "BPRI-1-11"],
      ])
      await trocarSalaAPartirDe(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-04"), aPartirDe: "2026-09-15", confirmarCapacidade: true })
      const daAula = (await alocacoesDa(db, turmaId)).filter((a) => a.aulaId === aulaId)
      expect(daAula.map((a) => [a.sala, a.origem, a.de, a.ate])).toEqual([
        ["BPRI-1-03", "sala_referencia", "2026-08-03", "2026-08-31"],
        ["BPRI-1-11", "ajuste_disciplina", "2026-09-01", "2026-09-30"],
        ["BPRI-1-04", "sala_referencia", "2026-10-01", null],
      ])
    })
  })

  it("keeps each period of the lesson when its day and slots change", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, semestreId, aulaId } = await comAjusteDeSetembro(ctx, db)
      const { aula, motivoSemSala } = await alterarAula(ctx, { id: aulaId, diaSemana: 5, faixaIds: await faixas(db, semestreId, 1, [1, 2]) })
      expect(motivoSemSala).toBeNull()
      const daAula = (await alocacoesDa(db, turmaId)).filter((a) => a.aulaId === aula.id)
      expect(daAula.map((a) => [a.sala, a.origem, a.de, a.ate])).toEqual([
        ["BPRI-1-03", "sala_referencia", "2026-08-03", "2026-08-31"],
        ["BPRI-1-11", "ajuste_disciplina", "2026-09-01", "2026-09-30"],
        ["BPRI-1-03", "sala_referencia", "2026-10-01", null],
      ])
    })
  })

  it("suggests rooms by every period in which the lesson uses the room of reference", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId } = await comAjusteDeSetembro(ctx, db)
      // Em 15/09 a Matemática está no ajuste, e volta à sala de referência em 1º/10: ela conta.
      expect((await sugestoesDeSala(ctx, { turmaId, aPartirDe: "2026-09-15" })).aulasNaSala).toBe(2)

      // Outra turma ocupa a BPRI-1-04 nas mesmas faixas a partir de 1º/10: livre em agosto não basta.
      const outra = await turmaComAulas(ctx, db, "932C")
      await trocarSalaAPartirDe(ctx, { turmaId: outra.turmaId, salaId: await idDe(db, "sala", "BPRI-1-04"), aPartirDe: "2026-10-01", confirmarCapacidade: true })
      const s = await sugestoesDeSala(ctx, { turmaId })
      expect([...s.sugestoes, ...s.foraDasSugestoes].find((x) => x.sala.codigo === "BPRI-1-04")).toMatchObject({ livres: 0, total: 2 })
    })
  })
})

describe("sala em que a turma já está, pela vigência (RN23)", () => {
  it("does not hide from the suggestions the room the class moves to only later", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId } = await turmaComAulas(ctx, db, "931C")
      await alocarSalaDeReferencia(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-03"), confirmarCapacidade: true })
      await trocarSalaAPartirDe(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-04"), aPartirDe: "2026-10-01", confirmarCapacidade: true })
      const codigos = (s: Awaited<ReturnType<typeof sugestoesDeSala>>) => [...s.sugestoes, ...s.foraDasSugestoes].map((x) => x.sala.codigo)
      expect(codigos(await sugestoesDeSala(ctx, { turmaId, aPartirDe: "2026-09-01" }))).toContain("BPRI-1-04")
      expect(codigos(await sugestoesDeSala(ctx, { turmaId, aPartirDe: "2026-10-01" }))).not.toContain("BPRI-1-04")
    })
  })

  it("does not take a room with a gap or an early end as the room of the whole period", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId } = await turmaComAulas(ctx, db, "931C")
      const salaId = await idDe(db, "sala", "BPRI-1-03")
      const v = schema.turmaSalaReferencia
      // Um histórico que os serviços não gravam: a BPRI-1-03 só até 30/09.
      await comAutor(db, ctx.usuario.id, async (tx) => {
        await tx.update(schema.turma).set({ salaReferenciaId: salaId }).where(eq(schema.turma.id, turmaId))
        await tx.insert(v).values({ turmaId, salaId, vigenteDesde: "2026-08-03", vigenteAte: "2026-09-30" })
      })
      expect((await previaDaAlocacao(ctx, { turmaId, salaId })).desde).toBe("2026-08-03")
      // E com um buraco de 1º a 14/09.
      await comAutor(db, ctx.usuario.id, async (tx) => {
        await tx.update(v).set({ vigenteAte: "2026-08-31" }).where(eq(v.turmaId, turmaId))
        await tx.insert(v).values({ turmaId, salaId, vigenteDesde: "2026-09-15" })
      })
      expect((await previaDaAlocacao(ctx, { turmaId, salaId })).desde).toBe("2026-08-03")
    })
  })
})

describe("capacidade e tipo da sala (RN22, RN25)", () => {
  it("refuses to fit a lesson without a lab into a lab", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, semestreId } = await turmaComAulas(ctx, db, "931C")
      const fisica = (await aulasSemSala(ctx, { semestreId })).itens.find((a) => a.turma.id === turmaId && a.aula.disciplina === "Física")!
      const erro = await recusa(encaixarAula(ctx, { aulaId: fisica.aula.id, salaId: await idDe(db, "sala", "BINF-1-02"), confirmarCapacidade: true }), "regra")
      expect(erro.message).toBe("A aula não é de laboratório: o encaixe é numa sala convencional, e a BINF-1-02 não é.")
    })
  })

  it("asks for confirmation when the class of the same name in the second semester does not fit the room", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const primeiro = await incluirSemestre(ctx, { codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-09" })
      await incluirSemestre(ctx, { codigo: "2027.2", inicio: "2027-08-02", fim: "2027-12-17", parId: primeiro.id })
      const noPrimeiro = await turmaComAulas(ctx, db, "941C", "2027.1")
      const noSegundo = await turmaComAulas(ctx, db, "941C", "2027.2")
      // Uma sala ativa com a capacidade da vistoria.
      const capacidades = await capacidadeDasSalas(db)
      const ativas = await db.select({ id: schema.sala.id, codigo: schema.sala.codigo }).from(schema.sala).where(eq(schema.sala.situacao, "ativa"))
      const sala = ativas
        .map((s) => ({ ...s, capacidade: capacidades.find((cap) => cap.salaId === s.id)?.capacidade ?? null }))
        .find((s) => s.capacidade !== null && s.capacidade >= 10)!
      await registrarEstimativa(ctx, { modo: "direta", turmaId: noPrimeiro.turmaId, alunos: 5 })
      await registrarEstimativa(ctx, { modo: "direta", turmaId: noSegundo.turmaId, alunos: sala.capacidade! + 10 })

      const previa = await previaDaAlocacao(ctx, { turmaId: noPrimeiro.turmaId, salaId: sala.id })
      const aviso = `A 941C do 2027.2 também recebe a ${sala.codigo} (RN22): são ${sala.capacidade! + 10} alunos para ${sala.capacidade} cadeiras. Confirme para gravar acima da capacidade.`
      expect(previa).toMatchObject({ capacidade: { situacao: "cabe" }, precisaConfirmar: true })
      expect(previa.avisos).toContain(aviso)
      const erro = await recusa(alocarSalaDeReferencia(ctx, { turmaId: noPrimeiro.turmaId, salaId: sala.id }), "regra")
      expect(erro).toMatchObject({ regra: "RN25", message: aviso })
      expect((await alocarSalaDeReferencia(ctx, { turmaId: noPrimeiro.turmaId, salaId: sala.id, confirmarCapacidade: true })).tambemEm).toMatchObject({
        turma: "941C",
      })
    })
  })
})

describe("turma de mesmo nome no 2º semestre (RN22, RN23)", () => {
  it("rewrites the class of the second semester when it reaches the room only after a later swap", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const primeiro = await incluirSemestre(ctx, { codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-09" })
      await incluirSemestre(ctx, { codigo: "2027.2", inicio: "2027-08-02", fim: "2027-12-17", parId: primeiro.id })
      const noPrimeiro = await turmaComAulas(ctx, db, "941C", "2027.1")
      const noSegundo = await turmaComAulas(ctx, db, "941C", "2027.2")
      const [a, b] = [await idDe(db, "sala", "BPRI-1-03"), await idDe(db, "sala", "BPRI-1-04")]
      // A 941C do 2027.2 está na BPRI-1-03 até 30/09 e vai para a BPRI-1-04 em 1º/10.
      await alocarSalaDeReferencia(ctx, { turmaId: noSegundo.turmaId, salaId: a, confirmarCapacidade: true })
      await trocarSalaAPartirDe(ctx, { turmaId: noSegundo.turmaId, salaId: b, aPartirDe: "2027-10-01", confirmarCapacidade: true })

      await alocarSalaDeReferencia(ctx, { turmaId: noPrimeiro.turmaId, salaId: b, confirmarCapacidade: true })
      const vigencias = await db
        .select({ salaId: schema.turmaSalaReferencia.salaId, de: schema.turmaSalaReferencia.vigenteDesde, ate: schema.turmaSalaReferencia.vigenteAte })
        .from(schema.turmaSalaReferencia)
        .where(eq(schema.turmaSalaReferencia.turmaId, noSegundo.turmaId))
      expect(vigencias).toEqual([{ salaId: b, de: "2027-08-02", ate: null }])
    })
  })
})
