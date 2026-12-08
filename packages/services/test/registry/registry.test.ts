import { comAutor, type Executor, schema } from "@aloca/database"
import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { hoje, somarDias } from "../../src/common"
import { EntradaInvalida } from "../../src/errors"
import { excluirBloco, incluirBloco, listarBlocos, renomearBloco } from "../../src/registry/blocks"
import { alterarCurso, desativarCurso, incluirCurso, listarCursos, reativarCurso } from "../../src/registry/courses"
import {
  incluirDisciplinaForaDaSala,
  listarDisciplinasForaDaSala,
  removerDisciplinaForaDaSala,
} from "../../src/registry/out-of-class"
import {
  alterarSala,
  codigoDaSala,
  desativarSala,
  detalharSala,
  encerrarIndisponibilidade,
  incluirSala,
  listarSalas,
  marcarIndisponibilidade,
  previaDaIndisponibilidade,
  reativarSala,
} from "../../src/registry/rooms"
import { listarFaixasPadrao, listarTurnos, salvarFaixasPadrao } from "../../src/registry/time-slots"
import { recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function salaId(db: Executor, codigo: string) {
  const [sala] = await db.select({ id: schema.sala.id }).from(schema.sala).where(eq(schema.sala.codigo, codigo))
  return sala.id
}
async function blocoId(db: Executor, sigla: string) {
  const [bloco] = await db.select({ id: schema.bloco.id }).from(schema.bloco).where(eq(schema.bloco.sigla, sigla))
  return bloco.id
}
async function cursoId(db: Executor, sigla: string) {
  const [curso] = await db.select({ id: schema.curso.id }).from(schema.curso).where(eq(schema.curso.sigla, sigla))
  return curso.id
}
async function semestreId(db: Executor, codigo: string) {
  const [semestre] = await db.select({ id: schema.semestre.id }).from(schema.semestre).where(eq(schema.semestre.codigo, codigo))
  return semestre.id
}

describe("blocos (UC20)", () => {
  it("lists the blocks with how many rooms each one has", async () => {
    const { itens } = await emTransacao(async (db) => listarBlocos(await contextoDe(db, "joana.prado"), undefined))
    expect(itens.map((b) => b.sigla)).toEqual(["BEDI", "BELE", "BINF", "BPRI", "BQUI"])
    expect(itens.reduce((total, b) => total + b.salas, 0)).toBe(26)
  })

  it("creates a block with the code in capitals, and refuses a repeated code or name", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      expect(await incluirBloco(ctx, { sigla: "bmec", nome: "Bloco de Mecânica" })).toMatchObject({ sigla: "BMEC", salas: 0 })
      expect((await recusa(incluirBloco(ctx, { sigla: "BPRI", nome: "Outro" }), "regra")).message).toBe("Já existe o bloco BPRI.")
      expect((await recusa(incluirBloco(ctx, { sigla: "BOUT", nome: "bloco principal" }), "regra")).message).toBe(
        "Já existe um bloco com o nome bloco principal.",
      )
      await recusa(incluirBloco(ctx, { sigla: "B1", nome: "Com número" }), "entrada_invalida")
    })
  })

  it("renames a block and deletes one without rooms", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const novo = await incluirBloco(ctx, { sigla: "BNOV", nome: "Bloco Novo" })
      expect((await renomearBloco(ctx, { id: novo.id, nome: "Bloco Anexo" })).nome).toBe("Bloco Anexo")
      await excluirBloco(ctx, { id: novo.id })
      expect((await listarBlocos(ctx, undefined)).itens.map((b) => b.sigla)).not.toContain("BNOV")
    })
  })

  it("RF004: refuses to delete a block that has rooms, listing the linked rooms (RN08)", async () => {
    const [quimica, principal] = await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      return [
        await recusa(excluirBloco(ctx, { id: await blocoId(db, "BQUI") }), "regra"),
        await recusa(excluirBloco(ctx, { id: await blocoId(db, "BPRI") }), "regra"),
      ]
    })
    expect(quimica.message).toBe(
      "O Bloco de Química tem 3 salas ligadas: BQUI-1-08, BQUI-1-13 e BQUI-2-04. Desative as salas que deixaram de existir; o bloco continua no histórico.",
    )
    expect(quimica.regra).toBe("RN08")
    // A sala desativada continua ligada ao bloco e aparece marcada.
    expect(principal.message).toContain("BPRI-1-03, BPRI-1-04,")
    expect(principal.message).toContain("BPRI-T-01 (desativada) e BPRI-T-05.")
  })

  it("is only changed by whoever can change Cadastros", async () => {
    await emTransacao(async (db) => {
      // Todos os papéis de exemplo alteram Cadastros: simula quem só consulta.
      const ctx = await contextoDe(db, "joana.prado")
      const soConsulta = { ...ctx, permissoes: { ...ctx.permissoes, cadastros: "consultar" as const } }
      await recusa(incluirBloco(soConsulta, { sigla: "BXX", nome: "Bloco X" }), "sem_permissao")
      expect((await listarBlocos(soConsulta, undefined)).itens.length).toBe(5)
    })
  })
})

describe("salas (UC21, RN06)", () => {
  it("shows capacity, defects, last inspection and situation", async () => {
    const { itens } = await emTransacao(async (db) => listarSalas(await contextoDe(db, "marina.costa"), undefined))
    expect(itens).toHaveLength(26)
    const sala = itens.find((s) => s.codigo === "BPRI-1-04")!
    expect(sala).toMatchObject({ tipo: "convencional", situacao: "ativa", ultimaVistoria: "2026-03-02", bloco: { sigla: "BPRI" } })
    expect(sala.capacidade).toBeGreaterThan(0)
    expect(itens.find((s) => s.codigo === "BPRI-1-03")!.capacidade).toBeNull()
    expect(itens.find((s) => s.codigo === "BPRI-T-01")!.situacao).toBe("desativada")
  })

  it("filters by block, type, situation and code", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const bqui = await listarSalas(ctx, { blocoId: await blocoId(db, "BQUI") })
      expect(bqui.itens.every((s) => s.bloco.sigla === "BQUI")).toBe(true)
      const labs = await listarSalas(ctx, { tipo: "laboratorio" })
      expect(labs.itens.length).toBeGreaterThan(0)
      expect(labs.itens.every((s) => s.tipo === "laboratorio")).toBe(true)
      expect((await listarSalas(ctx, { situacao: "desativada" })).itens.map((s) => s.codigo)).toEqual(["BPRI-T-01"])
      expect((await listarSalas(ctx, { busca: "bpri-1-2" })).itens.every((s) => s.codigo.startsWith("BPRI-1-2"))).toBe(true)
    })
  })

  it("builds the code BLOCO-ANDAR-NÚMERO, with T on the ground floor", () => {
    expect(codigoDaSala("BPRI", 0, "1")).toBe("BPRI-T-01")
    expect(codigoDaSala("BINF", 2, "105")).toBe("BINF-2-105")
  })

  it("creates a room with unknown capacity until the first inspection (RN10)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const sala = await incluirSala(ctx, { blocoId: await blocoId(db, "BINF"), andar: 2, numero: "9", tipo: "laboratorio", nomeNoHorario: "LAB. 2-09 (30)" })
      expect(sala).toMatchObject({ codigo: "BINF-2-09", capacidade: null, nomeNoHorario: "LAB. 2-09 (30)", situacao: "ativa" })
      const repetida = await recusa(incluirSala(ctx, { blocoId: await blocoId(db, "BINF"), andar: 2, numero: "09" }), "regra")
      expect(repetida.message).toBe("Já existe a sala BINF-2-09.")
    })
  })

  it("keeps the name in the official timetable only for labs, and unique", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const sala = await incluirSala(ctx, { blocoId: await blocoId(db, "BEDI"), andar: 1, numero: "50", nomeNoHorario: "Sem efeito" })
      expect(sala.nomeNoHorario).toBeNull()
      const [lab] = (await listarSalas(ctx, { tipo: "laboratorio" })).itens.filter((s) => s.nomeNoHorario)
      await recusa(alterarSala(ctx, { id: sala.id, tipo: "laboratorio", nomeNoHorario: lab.nomeNoHorario!.toLowerCase() }), "regra")
    })
  })

  it("refuses to change the type or deactivate a room that is a class's room of reference", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const id = await salaId(db, "BPRI-1-24")
      const detalhe = await detalharSala(ctx, { id })
      expect(detalhe.turmasDeReferencia.length).toBeGreaterThan(0)
      const tipo = await recusa(alterarSala(ctx, { id, tipo: "laboratorio" }), "regra")
      expect(tipo.message).toContain("troque a sala dessas turmas antes de mudar o tipo")
      const desativar = await recusa(desativarSala(ctx, { id }), "regra")
      expect(desativar.message).toBe(
        `A BPRI-1-24 é sala de referência da ${detalhe.turmasDeReferencia.join(", ")}: troque a sala dessas turmas antes de desativar.`,
      )
    })
  })

  it("protects the room of reference of a class that has no lessons yet", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const sala = await incluirSala(ctx, { blocoId: await blocoId(db, "BEDI"), andar: 1, numero: "52" })
      const [semestre] = await db.select().from(schema.semestre).where(eq(schema.semestre.codigo, "2026.2"))
      await comAutor(db, ctx.usuario.id, (tx) =>
        tx.insert(schema.turma).values({
          semestreId: semestre.id,
          cursoId: 1,
          turnoId: 1,
          nome: "111C",
          origemCadastro: "manual",
          salaReferenciaId: sala.id,
        }),
      )
      expect((await detalharSala(ctx, { id: sala.id })).turmasDeReferencia).toEqual(["111C"])
      const erro = await recusa(desativarSala(ctx, { id: sala.id }), "regra")
      expect(erro.message).toBe("A BEDI-1-52 é sala de referência da 111C: troque a sala dessas turmas antes de desativar.")
    })
  })

  it("deactivates and reactivates a room with no class", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const sala = await incluirSala(ctx, { blocoId: await blocoId(db, "BEDI"), andar: 1, numero: "51" })
      expect((await desativarSala(ctx, { id: sala.id })).situacao).toBe("desativada")
      expect((await reativarSala(ctx, { id: sala.id })).situacao).toBe("ativa")
    })
  })

  it("details the items of the last inspection", async () => {
    const detalhe = await emTransacao(async (db) =>
      detalharSala(await contextoDe(db, "joana.prado"), { id: await salaId(db, "BPRI-1-04") }),
    )
    expect(detalhe.itens.map((i) => i.item)).toContain("Projetor")
    expect(detalhe.itens.every((i) => i.emCondicoes === i.totalPresente - i.comProblema)).toBe(true)
  })
})

describe("indisponibilidade (UC22, RN12)", () => {
  it("previews what the period would hit, without writing", async () => {
    const { itens } = await emTransacao(async (db) =>
      previaDaIndisponibilidade(await contextoDe(db, "joana.prado"), {
        salaId: await salaId(db, "BPRI-1-24"),
        de: "2026-04-13",
        ate: "2026-04-17",
      }),
    )
    expect(itens.length).toBeGreaterThan(0)
    expect(itens.some((u) => u.tipo === "aula" && u.rotulo.startsWith("912C · "))).toBe(true)
    expect(itens.every((u) => u.faixas > 0)).toBe(true)
  })

  it("marks the room unavailable today and ends it", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const id = await salaId(db, "BPRI-1-03")
      const marcada = await marcarIndisponibilidade(ctx, { salaId: id, de: hoje(), ate: somarDias(hoje(), 5), motivo: "Reforma" })
      expect(marcada.situacao).toBe("indisponivel")
      expect(marcada.indisponibilidade).toMatchObject({ de: hoje(), motivo: "Reforma" })
      const encerrada = await encerrarIndisponibilidade(ctx, { id: marcada.indisponibilidade!.id })
      expect(encerrada.situacao).toBe("ativa")
      expect(encerrada.indisponibilidade).toBeNull()
    })
  })

  it("ends one that started before today on yesterday, keeping the past", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const id = await salaId(db, "BPRI-1-03")
      const marcada = await marcarIndisponibilidade(ctx, { salaId: id, de: somarDias(hoje(), -3), ate: somarDias(hoje(), 3), motivo: "Pintura" })
      await encerrarIndisponibilidade(ctx, { id: marcada.indisponibilidade!.id })
      const [linha] = await db.select().from(schema.indisponibilidadeSala).where(eq(schema.indisponibilidadeSala.id, marcada.indisponibilidade!.id))
      expect(linha.ate).toBe(somarDias(hoje(), -1))
    })
  })

  it("refuses two unavailabilities of the same room in overlapping periods", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const id = await salaId(db, "BPRI-1-03")
      await marcarIndisponibilidade(ctx, { salaId: id, de: hoje(), ate: somarDias(hoje(), 5), motivo: "Reforma" })
      const erro = await recusa(
        marcarIndisponibilidade(ctx, { salaId: id, de: somarDias(hoje(), 2), ate: somarDias(hoje(), 9), motivo: "Outra" }),
        "conflito",
      )
      expect(erro.regra).toBe("RN12")
    })
  })

  it("says the end comes before the start", async () => {
    const erro = await emTransacao(async (db) =>
      recusa(
        marcarIndisponibilidade(await contextoDe(db, "joana.prado"), { salaId: 1, de: "2026-05-10", ate: "2026-05-01", motivo: "x" }),
        "entrada_invalida",
      ),
    )
    expect((erro as EntradaInvalida).campos.ate).toEqual(["A data final vem antes da inicial."])
  })
})

describe("cursos (UC03)", () => {
  it("lists the courses with level and block of reference", async () => {
    const { itens } = await emTransacao(async (db) => listarCursos(await contextoDe(db, "marina.costa"), undefined))
    expect(itens.find((c) => c.sigla === "DS")).toMatchObject({
      nome: "Desenvolvimento de Sistemas",
      ativo: true,
      blocoReferencia: { sigla: "BINF" },
    })
  })

  it("creates and changes a course, and refuses a repeated code or name", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const curso = await incluirCurso(ctx, { sigla: "mec", nome: "Mecânica", nivel: "tecnico_integrado" })
      expect(curso).toMatchObject({ sigla: "MEC", blocoReferencia: null })
      const alterado = await alterarCurso(ctx, { id: curso.id, nome: "Mecânica Industrial", nivel: "subsequente", blocoReferenciaId: await blocoId(db, "BEDI") })
      expect(alterado).toMatchObject({ nome: "Mecânica Industrial", nivel: "subsequente", blocoReferencia: { sigla: "BEDI" } })
      expect((await recusa(incluirCurso(ctx, { sigla: "DS", nome: "Outro", nivel: "superior" }), "regra")).message).toBe(
        "Já existe o curso com a sigla DS.",
      )
      expect((await recusa(incluirCurso(ctx, { sigla: "OUT", nome: "letras", nivel: "superior" }), "regra")).message).toBe(
        "Já existe um curso com esse nome.",
      )
    })
  })

  it("refuses to deactivate a course with classes in the working semester, and deactivates one without", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const erro = await recusa(desativarCurso(ctx, { id: await cursoId(db, "DS") }), "regra")
      expect(erro.message).toMatch(/^Desenvolvimento de Sistemas tem \d+ turmas? no semestre de trabalho/)
      const curso = await incluirCurso(ctx, { sigla: "MEC", nome: "Mecânica", nivel: "tecnico_integrado" })
      expect((await desativarCurso(ctx, { id: curso.id })).ativo).toBe(false)
      expect((await reativarCurso(ctx, { id: curso.id })).ativo).toBe(true)
    })
  })

  it("clears the block of reference of the courses when the block is deleted", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const bloco = await incluirBloco(ctx, { sigla: "BMEC", nome: "Bloco de Mecânica" })
      const curso = await incluirCurso(ctx, { sigla: "MEC", nome: "Mecânica", nivel: "tecnico_integrado", blocoReferenciaId: bloco.id })
      await excluirBloco(ctx, { id: bloco.id })
      expect((await listarCursos(ctx, undefined)).itens.find((c) => c.id === curso.id)!.blocoReferencia).toBeNull()
    })
  })
})

describe("turnos e faixas de horário (UC04)", () => {
  const MANHA = [
    { inicio: "07:10", fim: "08:00" },
    { inicio: "08:00", fim: "08:40" },
    { inicio: "08:40", fim: "09:30" },
    { inicio: "09:50", fim: "10:40" },
    { inicio: "10:40", fim: "11:30" },
    { inicio: "11:30", fim: "12:20" },
  ]
  const horarios = (turno: { faixas: { inicio: string; fim: string }[] }) => turno.faixas.map((f) => [f.inicio, f.fim])

  it("lists the three shifts with the slots of the semester", async () => {
    const { itens } = await emTransacao(async (db) =>
      listarTurnos(await contextoDe(db, "marina.costa"), { semestreId: await semestreId(db, "2026.1") }),
    )
    expect(itens.map((t) => t.nome)).toEqual(["Manhã", "Tarde", "Noite"])
    expect(itens[0].faixas[0]).toMatchObject({ ordem: 1, inicio: "07:00", fim: "07:50" })
  })

  it("lists the institution slots", async () => {
    const { itens } = await emTransacao(async (db) => listarFaixasPadrao(await contextoDe(db, "marina.costa"), undefined))
    expect(itens.map((t) => [t.nome, t.faixas.length])).toEqual([
      ["Manhã", 6],
      ["Tarde", 6],
      ["Noite", 4],
    ])
    expect(itens[0].faixas[0]).toMatchObject({ ordem: 1, inicio: "07:00", fim: "07:50" })
  })

  it("saving the default changes the working and preparing semesters, keeping the ids", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const [trabalhoAntes] = (await listarTurnos(ctx, { semestreId: await semestreId(db, "2026.1") })).itens
      const [preparacaoAntes] = (await listarTurnos(ctx, { semestreId: await semestreId(db, "2026.2") })).itens

      const salvo = await salvarFaixasPadrao(ctx, { turnoId: 1, faixas: MANHA })

      expect(horarios(salvo)).toEqual(MANHA.map((f) => [f.inicio, f.fim]))
      const [trabalho] = (await listarTurnos(ctx, { semestreId: await semestreId(db, "2026.1") })).itens
      const [preparacao] = (await listarTurnos(ctx, { semestreId: await semestreId(db, "2026.2") })).itens
      expect(horarios(trabalho)).toEqual(horarios(salvo))
      expect(horarios(preparacao)).toEqual(horarios(salvo))
      expect(trabalho.faixas.map((f) => f.id)).toEqual(trabalhoAntes.faixas.map((f) => f.id))
      expect(preparacao.faixas.map((f) => f.id)).toEqual(preparacaoAntes.faixas.map((f) => f.id))
    })
  })

  it("closed semesters keep their slots", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      await salvarFaixasPadrao(ctx, { turnoId: 1, faixas: MANHA })
      const [manha] = (await listarTurnos(ctx, { semestreId: await semestreId(db, "2025.2") })).itens
      expect(manha.faixas[0]).toMatchObject({ inicio: "07:00", fim: "07:50" })
    })
  })

  it("refuses removing a slot in use in the working semester, saving nothing", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const erro = await recusa(salvarFaixasPadrao(ctx, { turnoId: 1, faixas: MANHA.slice(0, 5) }), "regra")
      expect(erro.message).toContain("A 6ª aula da manhã está em uso no semestre 2026.1")

      const [padrao] = (await listarFaixasPadrao(ctx, undefined)).itens
      const [preparacao] = (await listarTurnos(ctx, { semestreId: await semestreId(db, "2026.2") })).itens
      expect(padrao.faixas).toHaveLength(6)
      expect(padrao.faixas[0].inicio).toBe("07:00")
      expect(preparacao.faixas).toHaveLength(6)
    })
  })

  it("without working or preparing semesters, saves only the default", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      await comAutor(db, ctx.usuario.id, (tx) => tx.update(schema.semestre).set({ situacao: "encerrado" }))

      const salvo = await salvarFaixasPadrao(ctx, { turnoId: 1, faixas: MANHA })

      expect(salvo.faixas[0].inicio).toBe("07:10")
      const [trabalho] = (await listarTurnos(ctx, { semestreId: await semestreId(db, "2026.1") })).itens
      expect(trabalho.faixas[0].inicio).toBe("07:00")
    })
  })

  it("is only changed by whoever can change Cadastros", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const soConsulta = { ...ctx, permissoes: { ...ctx.permissoes, cadastros: "consultar" as const } }
      await recusa(salvarFaixasPadrao(soConsulta, { turnoId: 1, faixas: MANHA }), "sem_permissao")
    })
  })

  it("refuses a slot that starts before the previous one ends", async () => {
    const erro = await emTransacao(async (db) =>
      recusa(
        salvarFaixasPadrao(await contextoDe(db, "joana.prado"), {
          turnoId: 1,
          faixas: [
            { inicio: "07:00", fim: "07:50" },
            { inicio: "07:40", fim: "08:30" },
          ],
        }),
        "entrada_invalida",
      ),
    )
    expect((erro as EntradaInvalida).campos["faixas.1.inicio"]).toEqual(["A 2ª aula começa antes do fim da 1ª."])
  })
})

describe("disciplinas fora da sala (UC05)", () => {
  it("lists, adds and removes, refusing a name already on the list", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      expect((await listarDisciplinasForaDaSala(ctx, undefined)).itens.map((d) => d.nome)).toEqual([
        "Arte",
        "Educação Física",
        "Estudo das Artes",
      ])
      const nova = await incluirDisciplinaForaDaSala(ctx, { nome: "Natação" })
      expect((await recusa(incluirDisciplinaForaDaSala(ctx, { nome: "educacao fisica" }), "regra")).message).toBe(
        "educacao fisica já está na lista.",
      )
      await removerDisciplinaForaDaSala(ctx, { id: nova.id })
      expect((await listarDisciplinasForaDaSala(ctx, undefined)).itens).toHaveLength(3)
    })
  })
})
