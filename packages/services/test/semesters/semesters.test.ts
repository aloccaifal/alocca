import { comAutor, type Executor, schema } from "@aloca/database"
import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { EntradaInvalida } from "../../src/errors"
import { listarTurnos } from "../../src/registry/time-slots"
import { marcarIndisponibilidade } from "../../src/registry/rooms"
import { herdarDoSemestreAnterior, previaDaHeranca } from "../../src/semesters/inheritance"
import { desmarcarDiaSemAula, listarDiasSemAula, marcarDiaSemAula } from "../../src/semesters/school-days"
import {
  alterarSemestre,
  desfazerAnoLetivo,
  excluirSemestre,
  formarAnoLetivo,
  incluirSemestre,
  listarSemestres,
  reabrirSemestre,
  tornarSemestreDeTrabalho,
} from "../../src/semesters/semesters"
import { recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function semestreId(db: Executor, codigo: string) {
  const [semestre] = await db.select({ id: schema.semestre.id }).from(schema.semestre).where(eq(schema.semestre.codigo, codigo))
  return semestre.id
}

describe("listarSemestres (UC01, UC45)", () => {
  it("lists the newest first, with situation, academic year and why each one cannot be deleted", async () => {
    const { itens } = await emTransacao(async (db) => listarSemestres(await contextoDe(db, "joana.prado"), undefined))
    expect(itens.map((s) => [s.codigo, s.situacao])).toEqual([
      ["2026.2", "em_preparacao"],
      ["2026.1", "de_trabalho"],
      ["2025.2", "encerrado"],
      ["2025.1", "encerrado"],
    ])
    expect(itens[0].anoLetivo?.nome).toBe("2026.1/2026.2")
    expect(itens[1].anoLetivo?.outroSemestreId).toBe(itens[0].id)
    expect(itens.map((s) => s.motivoParaNaoExcluir)).toEqual([
      null,
      "É o semestre de trabalho.",
      "Semestres encerrados ficam no histórico de vistorias, mapas e indicadores.",
      "Semestres encerrados ficam no histórico de vistorias, mapas e indicadores.",
    ])
  })
})

describe("incluirSemestre", () => {
  it("creates the semester in preparation with the institution slots", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await comAutor(db, ctx.usuario.id, (tx) =>
        tx
          .update(schema.faixaPadrao)
          .set({ inicio: "07:10" })
          .where(and(eq(schema.faixaPadrao.turnoId, 1), eq(schema.faixaPadrao.ordem, 1))),
      )
      const novo = await incluirSemestre(ctx, { codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-09" })
      expect(novo).toMatchObject({ situacao: "em_preparacao", anoLetivo: null, motivoParaNaoExcluir: null })
      const turnos = (await listarTurnos(ctx, { semestreId: novo.id })).itens
      expect(turnos.map((t) => t.faixas.length)).toEqual([6, 6, 4])
      expect(turnos[0].faixas[0]).toMatchObject({ inicio: "07:10", fim: "07:50" })

      const segundo = await incluirSemestre(ctx, { codigo: "2027.2", inicio: "2027-08-02", fim: "2027-12-17", parId: novo.id })
      expect(segundo.anoLetivo?.nome).toBe("2027.1/2027.2")
    })
  })

  it("refuses a repeated code, overlapping dates and dates out of order", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      expect((await recusa(incluirSemestre(ctx, { codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" }), "regra")).message).toBe(
        "Este semestre já está cadastrado.",
      )
      expect((await recusa(incluirSemestre(ctx, { codigo: "2027.1", inicio: "2026-12-01", fim: "2027-06-30" }), "regra")).message).toBe(
        "As datas coincidem com o semestre 2026.2 (2026-08-03 a 2026-12-18). Ajuste o início ou o término.",
      )
      expect((await recusa(incluirSemestre(ctx, { codigo: "2024.2", inicio: "2027-08-02", fim: "2027-12-17" }), "regra")).message).toMatch(
        /^As datas não seguem a ordem dos semestres/,
      )
    })
  })

  it("refuses a pair that is not the next or previous semester, or already has an academic year", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const erro = await recusa(
        incluirSemestre(ctx, { codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-09", parId: await semestreId(db, "2026.2") }),
        "regra",
      )
      expect(erro.message).toBe("Escolha o semestre anterior ou o seguinte, ainda sem ano letivo do técnico.")
    })
  })

  it("says what is wrong in the code and the dates", async () => {
    const erro = (await emTransacao(async (db) =>
      recusa(incluirSemestre(await contextoDe(db, "marina.costa"), { codigo: "2027-1", inicio: "2027-07-09", fim: "2027-02-08" }), "entrada_invalida"),
    )) as EntradaInvalida
    expect(erro.campos.codigo).toEqual(["O semestre se escreve como 2026.1 ou 2026.2."])
    expect(erro.campos.fim).toEqual(["Informe um término posterior ao início."])
  })

  it("is only for whoever can change Semestres", async () => {
    await emTransacao(async (db) =>
      recusa(incluirSemestre(await contextoDe(db, "joana.prado"), { codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-09" }), "sem_permissao"),
    )
  })
})

describe("alterarSemestre e excluirSemestre", () => {
  it("changes the dates of the semester in preparation only", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      expect(await alterarSemestre(ctx, { id: await semestreId(db, "2026.2"), inicio: "2026-08-10", fim: "2026-12-18" })).toMatchObject({
        inicio: "2026-08-10",
      })
      await recusa(alterarSemestre(ctx, { id: await semestreId(db, "2026.1"), inicio: "2026-02-09", fim: "2026-07-17" }), "regra")
    })
  })

  it("keeps the days without classes inside the new dates", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await marcarDiaSemAula(ctx, { data: "2026-12-15", motivo: "Recesso" })
      const erro = await recusa(alterarSemestre(ctx, { id: await semestreId(db, "2026.2"), inicio: "2026-08-03", fim: "2026-12-10" }), "regra")
      expect(erro.message).toBe("O dia sem aula 15/12/2026 ficaria fora do semestre. Desmarque-o antes de mudar as datas.")
    })
  })

  it("deletes the semester in preparation and undoes its academic year", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await excluirSemestre(ctx, { id: await semestreId(db, "2026.2") })
      const { itens } = await listarSemestres(ctx, undefined)
      expect(itens.map((s) => s.codigo)).toEqual(["2026.1", "2025.2", "2025.1"])
      expect(itens[0].anoLetivo).toBeNull()
    })
  })

  it("keeps the working semester and the closed ones", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      expect((await recusa(excluirSemestre(ctx, { id: await semestreId(db, "2026.1") }), "regra")).message).toBe("É o semestre de trabalho.")
      await recusa(excluirSemestre(ctx, { id: await semestreId(db, "2025.1") }), "regra")
    })
  })
})

describe("ano letivo do técnico (RN02)", () => {
  it("undoes and forms the academic year again", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const primeiro = await semestreId(db, "2026.1")
      const segundo = await semestreId(db, "2026.2")
      expect((await desfazerAnoLetivo(ctx, { id: segundo })).anoLetivo).toBeNull()
      expect((await formarAnoLetivo(ctx, { semestreId: segundo, outroSemestreId: primeiro })).anoLetivo?.nome).toBe("2026.1/2026.2")
    })
  })

  it("refuses a semester that already has one, or one that is not next to it", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const erro = await recusa(
        formarAnoLetivo(ctx, { semestreId: await semestreId(db, "2026.2"), outroSemestreId: await semestreId(db, "2026.1") }),
        "regra",
      )
      expect(erro.message).toBe("O 2026.2 já está no ano letivo 2026.1/2026.2.")
      await desfazerAnoLetivo(ctx, { id: await semestreId(db, "2026.2") })
      await recusa(
        formarAnoLetivo(ctx, { semestreId: await semestreId(db, "2026.2"), outroSemestreId: await semestreId(db, "2025.2") }),
        "regra",
      )
    })
  })
})

describe("tornarSemestreDeTrabalho (decisão 19)", () => {
  it("makes the semester in preparation the working one and closes the current one", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      expect((await tornarSemestreDeTrabalho(ctx, { id: await semestreId(db, "2026.2") })).situacao).toBe("de_trabalho")
      const { itens } = await listarSemestres(ctx, undefined)
      expect(itens.filter((s) => s.situacao === "de_trabalho").map((s) => s.codigo)).toEqual(["2026.2"])
      expect(itens.find((s) => s.codigo === "2026.1")!.situacao).toBe("encerrado")
    })
  })

  it("needs time slots in the three shifts", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const novo = await incluirSemestre(ctx, { codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-09" })
      await db.delete(schema.faixaHorario).where(and(eq(schema.faixaHorario.semestreId, novo.id), eq(schema.faixaHorario.turnoId, 2)))
      const erro = await recusa(tornarSemestreDeTrabalho(ctx, { id: novo.id }), "regra")
      expect(erro.message).toBe("Cadastre as faixas de horário da tarde antes de tornar o 2027.1 o semestre de trabalho.")
    })
  })

  it("refuses a closed semester", async () => {
    await emTransacao(async (db) =>
      recusa(tornarSemestreDeTrabalho(await contextoDe(db, "marina.costa"), { id: await semestreId(db, "2025.2") }), "regra"),
    )
  })
})

describe("reabrirSemestre: desfazer o encerramento", () => {
  const situacoes = async (ctx: Awaited<ReturnType<typeof contextoDe>>) =>
    Object.fromEntries((await listarSemestres(ctx, undefined)).itens.map((s) => [s.codigo, s.situacao]))

  it("undoes 'tornar de trabalho' by mistake: the closed one is the working one again, and the newer goes back to preparation", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await tornarSemestreDeTrabalho(ctx, { id: await semestreId(db, "2026.2") })
      expect((await reabrirSemestre(ctx, { id: await semestreId(db, "2026.1") })).situacao).toBe("de_trabalho")
      expect(await situacoes(ctx)).toEqual({ "2026.2": "em_preparacao", "2026.1": "de_trabalho", "2025.2": "encerrado", "2025.1": "encerrado" })
      const registros = await db
        .select({ detalhe: schema.registroHistorico.detalhe })
        .from(schema.registroHistorico)
        .where(and(eq(schema.registroHistorico.entidade, "semestre"), eq(schema.registroHistorico.registroId, String(await semestreId(db, "2026.1"))), eq(schema.registroHistorico.acao, "alteracao")))
      expect(registros.map((r) => r.detalhe)).toContain("Semestre 2026.1 reaberto")
    })
  })

  it("reopening an older one sends the current working one, which is newer, back to preparation", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await reabrirSemestre(ctx, { id: await semestreId(db, "2025.2") })
      expect(await situacoes(ctx)).toEqual({ "2026.2": "em_preparacao", "2026.1": "em_preparacao", "2025.2": "de_trabalho", "2025.1": "encerrado" })
    })
  })

  it("refuses a semester that is not closed, and who only consults", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const erro = await recusa(reabrirSemestre(ctx, { id: await semestreId(db, "2026.2") }), "regra")
      expect(erro.message).toBe("Só o semestre encerrado se reabre; o 2026.2 está em preparação.")
      await recusa(reabrirSemestre(await contextoDe(db, "joana.prado"), { id: await semestreId(db, "2025.2") }), "sem_permissao")
    })
  })
})

describe("dias sem aula (RN36)", () => {
  it("marks a day in the semester it falls in, and unmarks it", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const dia = await marcarDiaSemAula(ctx, { data: "2026-09-07", motivo: "Independência" })
      expect(dia.semestreId).toBe(await semestreId(db, "2026.2"))
      expect((await listarDiasSemAula(ctx, { semestreId: dia.semestreId })).itens.map((d) => d.data)).toContain("2026-09-07")
      expect((await recusa(marcarDiaSemAula(ctx, { data: "2026-09-07", motivo: "De novo" }), "regra")).message).toBe(
        "Este dia já está marcado como dia sem aula.",
      )
      await desmarcarDiaSemAula(ctx, { id: dia.id })
      expect((await listarDiasSemAula(ctx, { semestreId: dia.semestreId })).itens.map((d) => d.data)).not.toContain("2026-09-07")
    })
  })

  it("refuses a day out of every semester, and one in a closed semester", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      expect((await recusa(marcarDiaSemAula(ctx, { data: "2026-07-20", motivo: "Férias" }), "regra")).message).toBe(
        "O dia 20/07/2026 não cai em nenhum semestre cadastrado.",
      )
      await recusa(marcarDiaSemAula(ctx, { data: "2025-09-08", motivo: "Passado" }), "regra")
    })
  })
})

describe("herança do semestre anterior (UC02, RF060, RF061)", () => {
  it("previews what the previous semester has, with the reason each record cannot come", async () => {
    const previa = await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // Uma sala com uso fixo fica indisponível no novo semestre.
      const [fixo] = await db.select().from(schema.usoFixo).limit(1)
      await marcarIndisponibilidade(await contextoDe(db, "joana.prado"), { salaId: fixo.salaId, de: "2026-08-10", ate: "2026-08-20", motivo: "Reforma" })
      return previaDaHeranca(ctx, { semestreId: await semestreId(db, "2026.2") })
    })
    expect(previa.origem.codigo).toBe("2026.1")
    const porGrupo = (g: string) => previa.registros.filter((r) => r.grupo === g)
    expect(porGrupo("usos_fixos")).toHaveLength(7)
    expect(porGrupo("destinacoes")).toHaveLength(7)
    expect(porGrupo("vistorias").length).toBeGreaterThan(15)
    expect(previa.registros.some((r) => r.motivo === "Sala indisponível nas datas do novo semestre.")).toBe(true)
  })

  it("does not bring a fixed use to a room and shift that already has a destination, and the reverse", async () => {
    const previa = await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const destino = await semestreId(db, "2026.2")
      const [fixo] = await db.select().from(schema.usoFixo).limit(1)
      const [curso] = await db.select().from(schema.curso).limit(1)
      await comAutor(db, ctx.usuario.id, (tx) =>
        tx.insert(schema.destinacao).values({ semestreId: destino, salaId: fixo.salaId, turnoId: fixo.turnoId, cursoId: curso.id }),
      )
      const resultado = await previaDaHeranca(ctx, { semestreId: destino })
      return { resultado, chave: `uso_fixo:${fixo.id}` }
    })
    expect(previa.resultado.registros.find((r) => r.chave === previa.chave)?.motivo).toBe(
      "A sala já tem destinação neste turno do novo semestre.",
    )
  })

  it("writes what was chosen, keeps inspections as drafts and confirms the preparation once", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const destino = await semestreId(db, "2026.2")
      const previa = await previaDaHeranca(ctx, { semestreId: destino })
      const escolhidos = previa.registros.filter((r) => !r.motivo).map((r) => r.chave)
      const resultado = await herdarDoSemestreAnterior(ctx, { semestreId: destino, escolhidos: [...escolhidos, "uso_fixo:9999"] })
      expect(resultado.gravados.usos_fixos).toBe(7)
      expect(resultado.gravados.destinacoes).toBe(7)
      expect(resultado.recusas).toEqual([{ descricao: "uso_fixo:9999", motivo: "O registro não está mais no semestre anterior." }])

      const vistorias = await db.select().from(schema.vistoria).where(eq(schema.vistoria.semestreId, destino))
      expect(vistorias).toHaveLength(resultado.gravados.vistorias)
      expect(new Set(vistorias.map((v) => v.situacao))).toEqual(new Set(["rascunho"]))

      const [semestre] = (await listarSemestres(ctx, undefined)).itens
      expect(semestre.herancaAplicadaEm).not.toBeNull()
      expect(semestre.motivoParaNaoExcluir).toBe("A preparação deste semestre já foi confirmada.")
      expect((await recusa(herdarDoSemestreAnterior(ctx, { semestreId: destino }), "regra")).message).toBe(
        "A preparação deste semestre já foi confirmada.",
      )
    })
  })

  it("leaves out a chosen record that cannot come, with the reason", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const destino = await semestreId(db, "2026.2")
      const [fixo] = await db.select().from(schema.usoFixo).limit(1)
      await marcarIndisponibilidade(await contextoDe(db, "joana.prado"), { salaId: fixo.salaId, de: "2026-08-10", ate: "2026-08-20", motivo: "Reforma" })
      const resultado = await herdarDoSemestreAnterior(ctx, { semestreId: destino, escolhidos: [`uso_fixo:${fixo.id}`] })
      expect(resultado.gravados.usos_fixos).toBe(0)
      expect(resultado.recusas[0].motivo).toBe("Sala indisponível nas datas do novo semestre.")
    })
  })

  it("inherits from another earlier semester when asked, and refuses a later one", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const destino = await semestreId(db, "2026.2")
      const padrao = await previaDaHeranca(ctx, { semestreId: destino })
      expect(padrao.origens.map((s) => s.codigo)).toEqual(["2026.1", "2025.2", "2025.1"])
      const escolhida = await previaDaHeranca(ctx, { semestreId: destino, origemId: await semestreId(db, "2025.2") })
      expect(escolhida.origem.codigo).toBe("2025.2")
      const erro = await recusa(previaDaHeranca(ctx, { semestreId: destino, origemId: destino }), "regra")
      expect(erro.message).toBe("A herança vem de um semestre anterior ao 2026.2.")
    })
  })

  it("is only for the semester in preparation", async () => {
    await emTransacao(async (db) =>
      recusa(previaDaHeranca(await contextoDe(db, "marina.costa"), { semestreId: await semestreId(db, "2026.1") }), "regra"),
    )
  })
})
