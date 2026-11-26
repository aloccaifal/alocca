import { comAutor, type Executor, schema } from "@aloca/database"
import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { type Conflito, EntradaInvalida } from "../../src/errors"
import {
  alterarTurma,
  detalharTurma,
  excluirTurma,
  incluirTurma,
  listarTurmas,
  registrarEstimativa,
  turmasDeOrigemPossiveis,
} from "../../src/allocation/classes"
import { destinarSala, listarDestinacoes, listarUsosFixos, registrarUsoFixo, removerDestinacao, removerUsoFixo } from "../../src/allocation/fixed-uses"
import { alterarAula, excluirAula, incluirAula, trocarDisciplinaDaAula } from "../../src/allocation/lessons"
import { alterarDisciplina, excluirDisciplina, excluirDisciplinaVazia, incluirDisciplina } from "../../src/allocation/subjects"
import { recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function id(db: Executor, tabela: "semestre" | "curso" | "sala" | "turma", valor: string) {
  const t = schema[tabela]
  const coluna = tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : tabela === "sala" ? schema.sala.codigo : schema.turma.nome
  const [linha] = await db.select({ id: t.id }).from(t).where(eq(coluna, valor))
  return linha.id
}

/** Faixas de um turno do semestre, pela ordem (1 é a 1ª aula). */
async function faixas(db: Executor, semestre: string, turnoId: number, ordens: number[]) {
  const linhas = await db
    .select({ id: schema.faixaHorario.id, ordem: schema.faixaHorario.ordem })
    .from(schema.faixaHorario)
    .where(and(eq(schema.faixaHorario.semestreId, await id(db, "semestre", semestre)), eq(schema.faixaHorario.turnoId, turnoId)))
  return ordens.map((o) => linhas.find((l) => l.ordem === o)!.id)
}

/** Uma turma de DS no 2026.2 (em preparação), de manhã, com a sala de referência dada. */
async function turmaNova(db: Executor, nome: string, salaCodigo?: string) {
  const ctx = await contextoDe(db, "marina.costa")
  const turma = await incluirTurma(ctx, { semestreId: await id(db, "semestre", "2026.2"), cursoId: await id(db, "curso", "DS"), turnoId: 1, nome })
  if (salaCodigo) {
    const salaId = await id(db, "sala", salaCodigo)
    // A sala vale desde o início do 2026.2, como a alocação gravaria (RN23).
    await comAutor(db, ctx.usuario.id, async (tx) => {
      await tx.update(schema.turma).set({ salaReferenciaId: salaId }).where(eq(schema.turma.id, turma.id))
      await tx.insert(schema.turmaSalaReferencia).values({ turmaId: turma.id, salaId, vigenteDesde: "2026-08-03" })
    })
  }
  const comDisciplina = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Matemática", docentes: ["Sílvia Moura"] })
  return { ctx, turma: comDisciplina, dt: comDisciplina.disciplinas[0].id }
}

describe("turmas (UC09)", () => {
  it("lists the classes of the semester with quantity, room of reference and situation", async () => {
    const { itens } = await emTransacao(async (db) =>
      listarTurmas(await contextoDe(db, "joana.prado"), { semestreId: await id(db, "semestre", "2026.1") }),
    )
    expect(itens).toHaveLength(23)
    expect(itens.find((t) => t.nome === "912C")).toMatchObject({
      curso: { sigla: "DS" },
      turno: { nome: "Manhã" },
      quantidadeConsiderada: 35,
      salaReferencia: { codigo: "BPRI-1-24" },
      origemCadastro: "horario_oficial",
    })
    expect(itens.find((t) => t.nome === "911C")!.situacao).toBe("sem_sala")
  })

  it("filters by course, situation and name", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestreId = await id(db, "semestre", "2026.1")
      const ds = await listarTurmas(ctx, { semestreId, cursoId: await id(db, "curso", "DS") })
      // A reoferta de Biologia fica no primeiro curso que tem a disciplina, DS (semente de demonstração).
      expect(ds.itens.map((t) => t.nome)).toEqual(["911C", "912C", "913C", "921C", "922C", "Reoferta de Biologia"])
      const semSala = await listarTurmas(ctx, { semestreId, situacao: "sem_sala" })
      expect(semSala.itens.every((t) => t.salaReferencia === null)).toBe(true)
      expect((await listarTurmas(ctx, { semestreId, busca: "letras" })).itens).toHaveLength(4)
    })
  })

  it("details a class with its subjects, lessons and the room of each one", async () => {
    const turma = await emTransacao(async (db) => detalharTurma(await contextoDe(db, "joana.prado"), { id: await id(db, "turma", "912C") }))
    expect(turma).toMatchObject({ aprovadosTurmaOrigem: 30, repetentesNoAno: 5, semestre: { codigo: "2026.1" } })
    const aulas = turma.disciplinas.flatMap((d) => d.aulas.map((a) => ({ disciplina: d.disciplina.nome, ...a })))
    expect(aulas.some((a) => a.sala?.codigo === "BPRI-1-24" && a.sala.origem === "sala_referencia")).toBe(true)
    const educacaoFisica = aulas.filter((a) => a.disciplina === "Educação Física")
    expect(educacaoFisica.length).toBeGreaterThan(0)
    expect(educacaoFisica.every((a) => a.foraDaSala === "disciplina_fora_da_sala" && a.sala === null)).toBe(true)
  })

  it("creates a class by hand, refusing a repeated name (RN07)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await id(db, "semestre", "2026.2")
      const turma = await incluirTurma(ctx, { semestreId, cursoId: await id(db, "curso", "DS"), turnoId: 1, nome: "931C" })
      expect(turma).toMatchObject({ origemCadastro: "manual", situacao: "sem_sala", estimativaAlunos: null })
      const erro = await recusa(incluirTurma(ctx, { semestreId, cursoId: await id(db, "curso", "EDI"), turnoId: 2, nome: "931c" }), "regra")
      expect(erro.message).toBe("Já existe a turma 931C (Desenvolvimento de Sistemas, Manhã) neste semestre. O nome não pode se repetir.")
      const ingresso = (await recusa(
        incluirTurma(ctx, { semestreId, cursoId: await id(db, "curso", "DS"), turnoId: 1, nome: "941C", deIngresso: true }),
        "entrada_invalida",
      )) as EntradaInvalida
      expect(ingresso.campos.vagasOfertadas).toEqual(["Informe as vagas ofertadas da turma de ingresso."])
    })
  })

  it("renames and deletes a class created by hand, but not one from the official timetable", async () => {
    await emTransacao(async (db) => {
      const { ctx, turma } = await turmaNova(db, "931C")
      expect((await alterarTurma(ctx, { id: turma.id, nome: "931D", cursoId: turma.curso.id, reoferta: false })).nome).toBe("931D")
      await excluirTurma(ctx, { id: turma.id })
      await recusa(detalharTurma(ctx, { id: turma.id }), "nao_encontrado")
      const oficial = await id(db, "turma", "912C")
      const erro = await recusa(excluirTurma(ctx, { id: oficial }), "regra")
      expect(erro.message).toContain("veio do horário oficial")

      // O nome é o que casa a turma com a próxima versão do horário; o resto dos dados muda.
      const { cursoId } = (await db.select().from(schema.turma).where(eq(schema.turma.id, oficial)))[0]
      const renomear = await recusa(alterarTurma(ctx, { id: oficial, nome: "912X", cursoId, reoferta: false }), "regra")
      expect(renomear.message).toContain("é pelo nome que a próxima versão do horário a encontra")
      expect((await alterarTurma(ctx, { id: oficial, nome: "912c", cursoId, reoferta: true })).reoferta).toBe(true)
    })
  })

  it("does not change a closed semester, and is only for whoever can change Alocação", async () => {
    await emTransacao(async (db) => {
      await recusa(
        incluirTurma(await contextoDe(db, "marina.costa"), { semestreId: await id(db, "semestre", "2025.2"), cursoId: 1, turnoId: 1, nome: "X" }),
        "regra",
      )
      await recusa(
        incluirTurma(await contextoDe(db, "joana.prado"), { semestreId: await id(db, "semestre", "2026.2"), cursoId: 1, turnoId: 1, nome: "X" }),
        "sem_permissao",
      )
    })
  })
})

describe("estimativa de alunos (UC10, RN14)", () => {
  it("offers the classes of the same course in the previous period, without reading the names", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // Uma turma de DS e uma de Letras no 2025.2, o período antes do ano letivo 2026.1/2026.2.
      const semestre2025 = await id(db, "semestre", "2025.2")
      await comAutor(db, ctx.usuario.id, async (tx) => {
        await tx.insert(schema.turma).values({ semestreId: semestre2025, cursoId: await id(db, "curso", "DS"), turnoId: 1, nome: "Turma A de DS", origemCadastro: "manual" })
        await tx.insert(schema.turma).values({ semestreId: semestre2025, cursoId: await id(db, "curso", "LET"), turnoId: 3, nome: "Turma de Letras", origemCadastro: "manual" })
      })
      const possiveis = await turmasDeOrigemPossiveis(ctx, { turmaId: await id(db, "turma", "912C") })
      expect(possiveis.itens.map((t) => [t.nome, t.semestre])).toEqual([["Turma A de DS", "2025.2"]])

      const turma = await registrarEstimativa(ctx, {
        modo: "origem",
        turmaId: await id(db, "turma", "912C"),
        turmaOrigemId: possiveis.itens[0].id,
        aprovados: 30,
        repetentes: 3,
      })
      expect(turma).toMatchObject({ estimativaAlunos: 33, turmaOrigem: { nome: "Turma A de DS", semestre: "2025.2" }, repetentesNoAno: 3 })
      expect(turma.estimativaAlteradaEm).not.toBeNull()

      const outroCurso = (await db.select().from(schema.turma).where(eq(schema.turma.nome, "Turma de Letras")))[0]
      const erro = await recusa(
        registrarEstimativa(ctx, { modo: "origem", turmaId: turma.id, turmaOrigemId: outroCurso.id, aprovados: 1 }),
        "regra",
      )
      expect(erro.message).toBe("A turma de origem precisa ser do mesmo curso, no período anterior.")
    })
  })

  it("uses the offered places of an entry class, or the number given", async () => {
    await emTransacao(async (db) => {
      const { ctx, turma } = await turmaNova(db, "931C")
      expect(await registrarEstimativa(ctx, { modo: "ingresso", turmaId: turma.id, vagas: 40 })).toMatchObject({
        deIngresso: true,
        vagasOfertadas: 40,
        estimativaAlunos: 40,
        turmaOrigem: null,
      })
      // A estimativa informada não é a das vagas: a turma deixa de ser de ingresso, como na origem.
      expect(await registrarEstimativa(ctx, { modo: "direta", turmaId: turma.id, alunos: 25 })).toMatchObject({ estimativaAlunos: 25, deIngresso: false })
    })
  })

  it("does not change the course of a class with an origin, or of the origin of another (RF033)", async () => {
    await emTransacao(async (db) => {
      const { ctx, turma } = await turmaNova(db, "931C")
      const origem = await id(db, "turma", "912C")
      await comAutor(db, ctx.usuario.id, (tx) => tx.update(schema.turma).set({ turmaOrigemId: origem }).where(eq(schema.turma.id, turma.id)))
      const edi = await id(db, "curso", "EDI")

      const comOrigem = await recusa(alterarTurma(ctx, { id: turma.id, nome: "931C", cursoId: edi, reoferta: false }), "regra")
      expect(comOrigem.message).toBe("A 931C tem turma de origem do curso atual. Registre a estimativa sem turma de origem antes de trocar o curso.")
      const daOrigem = await recusa(alterarTurma(ctx, { id: origem, nome: "912C", cursoId: edi, reoferta: false }), "regra")
      expect(daOrigem.message).toBe("A 912C é a turma de origem da 931C. Troque a origem da 931C antes de trocar o curso.")

      await registrarEstimativa(ctx, { modo: "direta", turmaId: turma.id, alunos: 30 })
      expect((await alterarTurma(ctx, { id: turma.id, nome: "931C", cursoId: edi, reoferta: false })).curso.sigla).toBe("EDI")
    })
  })
})

describe("disciplinas da turma (RF035, RF041)", () => {
  it("adds, changes and removes a subject, reusing teachers by name", async () => {
    await emTransacao(async (db) => {
      const { ctx, turma, dt } = await turmaNova(db, "931C")
      const docentes = (await db.select().from(schema.docente)).length
      const com = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Física", docentes: ["otávio prado"], quantidadeAlunos: 30 })
      expect((await db.select().from(schema.docente)).length).toBe(docentes)
      expect(com.disciplinas.find((d) => d.disciplina.nome === "Física")).toMatchObject({ quantidadeAlunos: 30, docentes: ["Otávio Prado"] })
      expect((await recusa(incluirDisciplina(ctx, { turmaId: turma.id, nome: "MATEMATICA" }), "regra")).message).toBe(
        "A turma já tem a disciplina MATEMATICA.",
      )
      const alterada = await alterarDisciplina(ctx, { id: dt, nome: "Matemática Aplicada", docentes: [], quantidadeAlunos: null })
      expect(alterada.disciplinas.map((d) => d.disciplina.nome)).toContain("Matemática Aplicada")
      const sem = await excluirDisciplina(ctx, { id: dt })
      expect(sem.disciplinas.map((d) => d.disciplina.nome)).toEqual(["Física"])
    })
  })
})

describe("excluirDisciplinaVazia", () => {
  it("tira a disciplina que não tem aula", async () => {
    await emTransacao(async (db) => {
      const { ctx, turma } = await turmaNova(db, "931C")
      const com = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Robótica" })
      const nova = com.disciplinas.find((d) => d.disciplina.nome === "Robótica")!
      const sem = await excluirDisciplinaVazia(ctx, { id: nova.id })
      expect(sem.disciplinas.map((d) => d.disciplina.nome)).not.toContain("Robótica")
    })
  })

  it("recusa a disciplina que já tem aula, sem levar a aula junto", async () => {
    await emTransacao(async (db) => {
      const { ctx, turma } = await turmaNova(db, "931C")
      const com = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Robótica" })
      const nova = com.disciplinas.find((d) => d.disciplina.nome === "Robótica")!
      // Outra pessoa gravou uma aula nela depois de criada.
      const { aula } = await incluirAula(ctx, { disciplinaTurmaId: nova.id, diaSemana: 2, faixaIds: await faixas(db, "2026.2", 2, [3]) })
      await recusa(excluirDisciplinaVazia(ctx, { id: nova.id }), "regra")
      const [ainda] = await db.select().from(schema.aula).where(eq(schema.aula.id, aula.id))
      expect(ainda).toBeDefined()
    })
  })
})

describe("aulas (RF028; RN19, RN24, RN32)", () => {
  it("gives a new lesson the class's room of reference when it is free", async () => {
    await emTransacao(async (db) => {
      const { ctx, dt } = await turmaNova(db, "931C", "BPRI-1-03")
      const { aula, motivoSemSala } = await incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana: 1, faixaIds: await faixas(db, "2026.2", 1, [1, 2]) })
      expect(motivoSemSala).toBeNull()
      expect(aula.sala).toMatchObject({ codigo: "BPRI-1-03", origem: "sala_referencia" })
      expect(aula).toMatchObject({ vigenteDesde: "2026-08-03", faixas: [{ ordem: 1, inicio: "07:00" }, { ordem: 2 }] })
    })
  })

  it("leaves the lesson without a room when the room is taken, out of the class's shift or with no room (RN24)", async () => {
    await emTransacao(async (db) => {
      const primeira = await turmaNova(db, "931C", "BPRI-1-03")
      await incluirAula(primeira.ctx, { disciplinaTurmaId: primeira.dt, diaSemana: 1, faixaIds: await faixas(db, "2026.2", 1, [1]) })
      const segunda = await turmaNova(db, "932C", "BPRI-1-03")
      const ocupada = await incluirAula(segunda.ctx, { disciplinaTurmaId: segunda.dt, diaSemana: 1, faixaIds: await faixas(db, "2026.2", 1, [1]) })
      expect(ocupada).toMatchObject({ motivoSemSala: "sala_ocupada", aula: { sala: null } })
      const contraturno = await incluirAula(segunda.ctx, { disciplinaTurmaId: segunda.dt, diaSemana: 2, faixaIds: await faixas(db, "2026.2", 2, [1]) })
      expect(contraturno.motivoSemSala).toBe("contraturno")
      const semSala = await turmaNova(db, "933C")
      expect((await incluirAula(semSala.ctx, { disciplinaTurmaId: semSala.dt, diaSemana: 3, faixaIds: await faixas(db, "2026.2", 1, [3]) })).motivoSemSala).toBe(
        "turma_sem_sala",
      )
      const lista = await listarTurmas(segunda.ctx, { semestreId: await id(db, "semestre", "2026.2") })
      expect(lista.itens.find((t) => t.nome === "932C")!.aulasSemSala).toBe(2)
    })
  })

  it("gives no room to a subject outside the classroom, and the lab to a lesson with a lab (RN21, RN32)", async () => {
    await emTransacao(async (db) => {
      const { ctx, turma } = await turmaNova(db, "931C", "BPRI-1-03")
      const comEF = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Educação Física" })
      const ef = comEF.disciplinas.find((d) => d.disciplina.nome === "Educação Física")!.id
      const fora = await incluirAula(ctx, { disciplinaTurmaId: ef, diaSemana: 4, faixaIds: await faixas(db, "2026.2", 1, [1]) })
      expect(fora).toMatchObject({ motivoSemSala: null, aula: { foraDaSala: "disciplina_fora_da_sala", sala: null } })
      const mat = comEF.disciplinas.find((d) => d.disciplina.nome === "Matemática")!.id
      const lab = await incluirAula(ctx, { disciplinaTurmaId: mat, diaSemana: 5, faixaIds: await faixas(db, "2026.2", 1, [1]), laboratorioNoHorario: "lab. 1-02 (40)" })
      expect(lab.aula).toMatchObject({ foraDaSala: "laboratorio", sala: { codigo: "BINF-1-02", origem: "horario_oficial" } })
    })
  })

  it("refuses two lessons of the class at the same time, and slots of two shifts", async () => {
    await emTransacao(async (db) => {
      const { ctx, dt } = await turmaNova(db, "931C", "BPRI-1-03")
      await incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana: 1, faixaIds: await faixas(db, "2026.2", 1, [1, 2]) })
      expect((await recusa(incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana: 1, faixaIds: await faixas(db, "2026.2", 1, [2]) }), "regra")).message).toBe(
        "A turma já tem aula de Matemática na segunda-feira nessa faixa.",
      )
      const duas = [...(await faixas(db, "2026.2", 1, [6])), ...(await faixas(db, "2026.2", 2, [1]))]
      await recusa(incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana: 2, faixaIds: duas }), "regra")
    })
  })

  it("moves a lesson to other slots keeping the room, and deletes it", async () => {
    await emTransacao(async (db) => {
      const { ctx, dt } = await turmaNova(db, "931C", "BPRI-1-03")
      const { aula } = await incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana: 1, faixaIds: await faixas(db, "2026.2", 1, [1]) })
      const movida = await alterarAula(ctx, { id: aula.id, diaSemana: 2, faixaIds: await faixas(db, "2026.2", 1, [3, 4]) })
      expect(movida.aula).toMatchObject({ diaSemana: 2, sala: { codigo: "BPRI-1-03" } })
      await excluirAula(ctx, { id: movida.aula.id })
      const turma = await detalharTurma(ctx, { id: (await db.select().from(schema.disciplinaTurma).where(eq(schema.disciplinaTurma.id, dt)))[0].turmaId })
      expect(turma.disciplinas[0].aulas).toEqual([])
    })
  })

  it("a lesson changed by hand becomes manual: the next PDF import does not own it", async () => {
    await emTransacao(async (db) => {
      const { ctx, dt } = await turmaNova(db, "931C", "BPRI-1-03")
      const { aula } = await incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana: 1, faixaIds: await faixas(db, "2026.2", 1, [1]) })
      await comAutor(db, ctx.usuario.id, async (tx) => {
        const [versao] = await tx
          .insert(schema.versaoHorario)
          .values({ semestreId: await id(tx, "semestre", "2026.2"), numero: 1, arquivo: "h.pdf", formato: "pdf", importadaPor: ctx.usuario.id })
          .returning()
        await tx.update(schema.aula).set({ versaoHorarioId: versao.id }).where(eq(schema.aula.id, aula.id))
      })
      const movida = await alterarAula(ctx, { id: aula.id, diaSemana: 2, faixaIds: await faixas(db, "2026.2", 1, [3]) })
      const [nova] = await db.select().from(schema.aula).where(eq(schema.aula.id, movida.aula.id))
      expect(nova.versaoHorarioId).toBeNull()
    })
  })
})

describe("troca da disciplina da aula (RF028)", () => {
  /** A 931C com Matemática na segunda, 1ª aula, na BPRI-1-03, vinda de uma versão do horário, e Física sem aulas. */
  async function comAula(db: Executor) {
    const { ctx, turma, dt } = await turmaNova(db, "931C", "BPRI-1-03")
    const comFisica = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Física" })
    const fisica = comFisica.disciplinas.find((d) => d.disciplina.nome === "Física")!.id
    const { aula } = await incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana: 1, faixaIds: await faixas(db, "2026.2", 1, [1]) })
    const versao = await comAutor(db, ctx.usuario.id, async (tx) => {
      const [v] = await tx
        .insert(schema.versaoHorario)
        .values({ semestreId: await id(tx, "semestre", "2026.2"), numero: 1, arquivo: "h.pdf", formato: "pdf", importadaPor: ctx.usuario.id })
        .returning()
      await tx.update(schema.aula).set({ versaoHorarioId: v.id }).where(eq(schema.aula.id, aula.id))
      return v.id
    })
    return { ctx, turma, dt, fisica, aula, versao }
  }

  it("ends the old lesson and gives its slot to the other subject, as a manual lesson", async () => {
    await emTransacao(async (db) => {
      const { ctx, turma, fisica, aula } = await comAula(db)
      const faixa1 = await faixas(db, "2026.2", 1, [1])
      const trocada = await trocarDisciplinaDaAula(ctx, { id: aula.id, disciplinaTurmaId: fisica, diaSemana: 1, faixaIds: faixa1 })
      expect(trocada).toMatchObject({ motivoSemSala: null, aula: { diaSemana: 1, sala: { codigo: "BPRI-1-03" } } })
      expect(trocada.aula.id).not.toBe(aula.id)
      const [nova] = await db.select().from(schema.aula).where(eq(schema.aula.id, trocada.aula.id))
      expect(nova).toMatchObject({ disciplinaTurmaId: fisica, versaoHorarioId: null })
      // No semestre em preparação, a aula que ainda não começou sai.
      expect(await db.select().from(schema.aula).where(eq(schema.aula.id, aula.id))).toEqual([])
      const detalhe = await detalharTurma(ctx, { id: turma.id })
      expect(detalhe.disciplinas.find((d) => d.disciplina.nome === "Matemática")!.aulas).toEqual([])
      expect(detalhe.disciplinas.find((d) => d.disciplina.nome === "Física")!.aulas.map((a) => a.id)).toEqual([trocada.aula.id])
    })
  })

  it("refuses a clash with another lesson and leaves the old lesson as it was", async () => {
    await emTransacao(async (db) => {
      const { ctx, dt, fisica, aula, versao } = await comAula(db)
      await incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana: 1, faixaIds: await faixas(db, "2026.2", 1, [2]) })
      const salaAntes = (await detalharTurma(ctx, { id: (await db.select().from(schema.disciplinaTurma).where(eq(schema.disciplinaTurma.id, dt)))[0].turmaId }))
        .disciplinas.find((d) => d.id === dt)!.aulas.find((a) => a.id === aula.id)!.sala
      const erro = await recusa(
        trocarDisciplinaDaAula(ctx, { id: aula.id, disciplinaTurmaId: fisica, diaSemana: 1, faixaIds: await faixas(db, "2026.2", 1, [1, 2]) }),
        "regra",
      )
      expect(erro.message).toBe(
        "A turma já tem aula de Matemática na segunda-feira nessa faixa. Se a turma é dividida em grupos, uma disciplina em cada, confirme a turma dividida.",
      )
      const [antiga] = await db.select().from(schema.aula).where(eq(schema.aula.id, aula.id))
      expect(antiga).toMatchObject({ disciplinaTurmaId: dt, versaoHorarioId: versao, vigenteAte: null })
      const turmaId = (await db.select().from(schema.disciplinaTurma).where(eq(schema.disciplinaTurma.id, dt)))[0].turmaId
      const depois = (await detalharTurma(ctx, { id: turmaId })).disciplinas.find((d) => d.id === dt)!.aulas.find((a) => a.id === aula.id)!
      expect(depois.sala).toEqual(salaAntes)
      expect(depois.sala).toMatchObject({ codigo: "BPRI-1-03" })
      expect((await detalharTurma(ctx, { id: turmaId })).disciplinas.find((d) => d.id === fisica)!.aulas).toEqual([])
    })
  })

  it("refuses a subject of another class", async () => {
    await emTransacao(async (db) => {
      const { ctx, aula } = await comAula(db)
      const outra = await turmaNova(db, "932C")
      await recusa(trocarDisciplinaDaAula(ctx, { id: aula.id, disciplinaTurmaId: outra.dt, diaSemana: 1, faixaIds: await faixas(db, "2026.2", 1, [1]) }), "regra")
    })
  })
})

describe("usos fixos e destinações (UC17, UC18, RN33)", () => {
  it("lists the fixed uses and the destinations of the semester", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestreId = await id(db, "semestre", "2026.1")
      expect((await listarUsosFixos(ctx, { semestreId })).itens).toHaveLength(7)
      expect((await listarDestinacoes(ctx, { semestreId })).itens).toHaveLength(7)
    })
  })

  it("registers and removes a fixed use, refusing a repeated one and a class's room", async () => {
    await emTransacao(async (db) => {
      const { ctx } = await turmaNova(db, "931C", "BPRI-1-03")
      const semestreId = await id(db, "semestre", "2026.2")
      const uso = await registrarUsoFixo(ctx, { semestreId, salaId: await id(db, "sala", "BPRI-1-07"), turnoId: 1, atividade: "Monitoria" })
      expect(uso).toMatchObject({ sala: { codigo: "BPRI-1-07" }, turno: { nome: "Manhã" } })
      await recusa(registrarUsoFixo(ctx, { semestreId, salaId: await id(db, "sala", "BPRI-1-07"), turnoId: 1, atividade: "Outra" }), "regra")
      const daTurma = await recusa(registrarUsoFixo(ctx, { semestreId, salaId: await id(db, "sala", "BPRI-1-03"), turnoId: 1, atividade: "X" }), "regra")
      expect(daTurma.message).toBe("A BPRI-1-03 é sala de referência da 931C nesse turno. Troque a sala de referência da turma antes.")
      await removerUsoFixo(ctx, { id: uso.id })
      expect((await listarUsosFixos(ctx, { semestreId })).itens).toEqual([])
    })
  })

  it("refuses a fixed use in a room that already has lessons in the shift (RN31)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // Aulas de laboratório no 2026.2 ocupam o BINF-1-02 na 2ª aula da manhã de segunda e de terça.
      const { dt } = await turmaNova(db, "931C")
      for (const diaSemana of [1, 2]) {
        await incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana, faixaIds: await faixas(db, "2026.2", 1, [2]), laboratorioNoHorario: "LAB. 1-02 (40)" })
      }
      const erro = (await recusa(
        registrarUsoFixo(ctx, { semestreId: await id(db, "semestre", "2026.2"), salaId: await id(db, "sala", "BINF-1-02"), turnoId: 1, atividade: "Projeto" }),
        "conflito",
      )) as Conflito
      expect(erro.regra).toBe("RN31")
      // A contagem é do semestre inteiro, com os dois dias, e não só do primeiro dia com conflito.
      const dias = new Set(erro.conflitos!.map((u) => new Date(`${u.data}T00:00:00Z`).getUTCDay()))
      expect([...dias].sort((a, b) => a - b)).toEqual([1, 2])
      const ocupadas = new Set(erro.conflitos!.map((u) => `${u.data}|${u.faixaHorarioId}`)).size
      expect(erro.message).toBe(`A BINF-1-02 já tem uso no turno da manhã em ${ocupadas} faixas do semestre.`)
    })
  })

  it("does not put a fixed use and a destination in the same room and shift", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await id(db, "semestre", "2026.2")
      const salaId = await id(db, "sala", "BPRI-1-07")
      await destinarSala(ctx, { semestreId, salaId, turnoId: 3, cursoId: await id(db, "curso", "LET") })
      expect((await recusa(registrarUsoFixo(ctx, { semestreId, salaId, turnoId: 3, atividade: "Coral" }), "regra")).message).toBe(
        "A sala já tem destinação nesse turno do semestre.",
      )
      await registrarUsoFixo(ctx, { semestreId, salaId, turnoId: 1, atividade: "Monitoria" })
      expect((await recusa(destinarSala(ctx, { semestreId, salaId, turnoId: 1, cursoId: await id(db, "curso", "LET") }), "regra")).message).toBe(
        "A sala já tem uso fixo não letivo nesse turno do semestre.",
      )
    })
  })

  it("destines a room to a course and removes it", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await id(db, "semestre", "2026.2")
      const destinacao = await destinarSala(ctx, { semestreId, salaId: await id(db, "sala", "BPRI-1-07"), turnoId: 3, cursoId: await id(db, "curso", "LET") })
      expect(destinacao).toMatchObject({ curso: { sigla: "LET" }, turno: { nome: "Noite" } })
      await recusa(destinarSala(ctx, { semestreId, salaId: await id(db, "sala", "BPRI-1-07"), turnoId: 3, cursoId: await id(db, "curso", "MAT") }), "regra")
      await removerDestinacao(ctx, { id: destinacao.id })
      expect((await listarDestinacoes(ctx, { semestreId })).itens).toEqual([])
    })
  })
})
