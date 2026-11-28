import { type Executor, schema } from "@aloca/database"
import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { EntradaInvalida } from "../../src/errors"
import {
  devolverItemAoFormulario,
  incluirItemVistoria,
  listarItensVistoria,
  renomearItemVistoria,
  tirarItemDoFormulario,
} from "../../src/inspection/catalog"
import {
  andamentoDaVistoria,
  concluirVistoria,
  descartarRascunho,
  detalharVistoria,
  formularioDaVistoria,
  salasDaVistoria,
  salvarRascunho,
  vistoriasDaSala,
} from "../../src/inspection/inspections"
import { listarSalas } from "../../src/registry/rooms"
import { recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function salaId(db: Executor, codigo: string) {
  const [sala] = await db.select({ id: schema.sala.id }).from(schema.sala).where(eq(schema.sala.codigo, codigo))
  return sala.id
}
async function semestreId(db: Executor, codigo: string) {
  const [semestre] = await db.select({ id: schema.semestre.id }).from(schema.semestre).where(eq(schema.semestre.codigo, codigo))
  return semestre.id
}
async function itemId(db: Executor, nome: string) {
  const [item] = await db.select({ id: schema.itemVistoria.id }).from(schema.itemVistoria).where(eq(schema.itemVistoria.nome, nome))
  return item.id
}

describe("catálogo (UC23)", () => {
  it("lists the items in the order of the form, with the ones out of it", async () => {
    const { itens } = await emTransacao(async (db) => listarItensVistoria(await contextoDe(db, "joana.prado"), undefined))
    expect(itens.map((i) => i.nome)).toEqual([
      "Projetor",
      "Ar-condicionado",
      "Quadro branco",
      "Tomadas",
      "Ventilador",
      "Computador do docente",
      "Retroprojetor",
    ])
    expect(itens.find((i) => i.nome === "Retroprojetor")!.noFormulario).toBe(false)
  })

  it("adds an item at the end, renames it, and takes it out of the form and back", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const item = await incluirItemVistoria(ctx, { nome: "Cortina" })
      expect(item).toMatchObject({ noFormulario: true, ordem: 8 })
      expect((await renomearItemVistoria(ctx, { id: item.id, nome: "Persiana" })).nome).toBe("Persiana")
      expect((await tirarItemDoFormulario(ctx, { id: item.id })).noFormulario).toBe(false)
      expect((await devolverItemAoFormulario(ctx, { id: item.id })).noFormulario).toBe(true)
      expect((await recusa(incluirItemVistoria(ctx, { nome: "projetor" }), "regra")).message).toBe("Já existe esse item no catálogo.")
    })
  })

  it("is only changed by whoever can change the Vistoria", async () => {
    await emTransacao(async (db) => recusa(incluirItemVistoria(await contextoDe(db, "marina.costa"), { nome: "Cortina" }), "sem_permissao"))
  })
})

describe("salas da vistoria (RN45)", () => {
  it("quem consulta a vistoria e não os cadastros abre as salas e o formulário da sala", async () => {
    await emTransacao(async (db) => {
      const base = await contextoDe(db, "joana.prado")
      // Um papel só de vistoria: sem acesso aos cadastros.
      const ctx = { ...base, permissoes: { ...base.permissoes, cadastros: "sem_acesso" as const, vistoria: "consultar" as const } }
      await recusa(listarSalas(ctx, {}), "sem_permissao")
      const { itens } = await salasDaVistoria(ctx, undefined)
      expect(itens.length).toBeGreaterThan(0)
      expect(itens.every((s) => s.situacao !== "desativada")).toBe(true)
      const [semestre] = await db.select({ id: schema.semestre.id }).from(schema.semestre).where(eq(schema.semestre.codigo, "2026.1"))
      const formulario = await formularioDaVistoria(ctx, { salaId: itens[0].id, semestreId: semestre.id })
      expect(formulario.itens.length).toBeGreaterThan(0)
    })
  })
})

describe("andamento (UC25)", () => {
  it("counts the active rooms and the inspections done in the working semester, by block", async () => {
    const andamento = await emTransacao(async (db) =>
      andamentoDaVistoria(await contextoDe(db, "marina.costa"), { semestreId: await semestreId(db, "2026.1") }),
    )
    expect(andamento.grupos.todas).toBe(25)
    expect(andamento.porBloco.reduce((t, b) => t + b.ativas, 0)).toBe(25)
    expect(andamento.porBloco.reduce((t, b) => t + b.feitas, 0)).toBe(andamento.grupos.todas - andamento.grupos.pendente)
    expect(andamento.salas.find((s) => s.codigo === "BPRI-1-03")!.situacao).toBe("pendente")
    expect(andamento.salas.some((s) => s.codigo === "BPRI-T-01")).toBe(false)
  })

  it("filters by group, block and code", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestre = await semestreId(db, "2026.1")
      const semCapacidade = await andamentoDaVistoria(ctx, { semestreId: semestre, grupo: "sem_capacidade" })
      expect(semCapacidade.salas.every((s) => s.capacidade === null)).toBe(true)
      expect(semCapacidade.salas).toHaveLength(semCapacidade.grupos.sem_capacidade)
      const busca = await andamentoDaVistoria(ctx, { semestreId: semestre, busca: "bqui" })
      expect(busca.salas.every((s) => s.codigo.startsWith("BQUI"))).toBe(true)
    })
  })

  it("has every room pending in the semester in preparation", async () => {
    const andamento = await emTransacao(async (db) =>
      andamentoDaVistoria(await contextoDe(db, "joana.prado"), { semestreId: await semestreId(db, "2026.2") }),
    )
    expect(andamento.grupos.pendente).toBe(andamento.grupos.todas)
  })
})

describe("vistoria da sala (UC24, RN09, RN50)", () => {
  it("saves a draft without changing the capacity, then concludes it", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const sala = await salaId(db, "BPRI-1-04")
      const semestre = await semestreId(db, "2026.2")
      const [antes] = (await listarSalas(ctx, { busca: "BPRI-1-04" })).itens
      const projetor = await itemId(db, "Projetor")

      const rascunho = await salvarRascunho(ctx, {
        salaId: sala,
        semestreId: semestre,
        cadeirasPresentes: 38,
        cadeirasNaoVerificadas: 3,
        itens: [{ itemVistoriaId: projetor, totalPresente: 1, naoVerificados: 1 }],
      })
      expect(rascunho).toMatchObject({ situacao: "rascunho", concluidaEm: null, semestre: { codigo: "2026.2" } })
      expect((await listarSalas(ctx, { busca: "BPRI-1-04" })).itens[0].capacidade).toBe(antes.capacidade)

      const formulario = await formularioDaVistoria(ctx, { salaId: sala, semestreId: semestre })
      expect(formulario.vistoria?.id).toBe(rascunho.id)
      expect(formulario.itens.map((i) => i.nome)).not.toContain("Retroprojetor")

      const { vistoria, capacidadeAntes, capacidadeDepois } = await concluirVistoria(ctx, {
        salaId: sala,
        semestreId: semestre,
        data: "2026-08-03",
        cadeirasPresentes: 38,
        cadeirasComProblema: 2,
        itens: [{ itemVistoriaId: projetor, totalPresente: 1, comProblema: 1, problema: "Lâmpada queimada" }],
      })
      expect(vistoria).toMatchObject({ id: rascunho.id, situacao: "concluida", cadeirasEmCondicoes: 36, data: "2026-08-03" })
      expect(capacidadeAntes).toBe(antes.capacidade)
      expect(capacidadeDepois).toBe(36)
      const [depois] = (await listarSalas(ctx, { busca: "BPRI-1-04" })).itens
      expect(depois.capacidade).toBe(36)
      expect(depois.defeitos).toEqual(["Projetor"])
    })
  })

  it("refuses to conclude with chairs not counted or units not checked (RN50)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const base = { salaId: await salaId(db, "BPRI-1-03"), semestreId: await semestreId(db, "2026.2") }
      const semCadeiras = (await recusa(concluirVistoria(ctx, base), "entrada_invalida")) as EntradaInvalida
      expect(semCadeiras.campos.cadeirasPresentes).toEqual(["Informe o total de cadeiras."])
      const naoVerificadas = (await recusa(
        concluirVistoria(ctx, { ...base, cadeirasPresentes: 40, cadeirasNaoVerificadas: 2 }),
        "entrada_invalida",
      )) as EntradaInvalida
      expect(naoVerificadas.campos.cadeirasNaoVerificadas).toEqual(["Há unidades não verificadas. Confira ou salve como rascunho."])
      const demais = (await recusa(
        salvarRascunho(ctx, { ...base, cadeirasPresentes: 10, cadeirasComProblema: 11 }),
        "entrada_invalida",
      )) as EntradaInvalida
      expect(demais.campos.cadeirasComProblema).toEqual(["Há mais cadeiras com problema do que cadeiras presentes."])
    })
  })

  it("discards a draft, and refuses one that does not exist", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const base = { salaId: await salaId(db, "BPRI-1-03"), semestreId: await semestreId(db, "2026.2") }
      await salvarRascunho(ctx, { ...base, cadeirasPresentes: 40 })
      await descartarRascunho(ctx, base)
      expect((await formularioDaVistoria(ctx, base)).vistoria).toBeNull()
      expect((await recusa(descartarRascunho(ctx, base), "regra")).message).toBe(
        "A BPRI-1-03 não tem rascunho de vistoria neste semestre.",
      )
    })
  })

  it("keeps a concluded inspection from going back to draft", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const base = { salaId: await salaId(db, "BPRI-1-04"), semestreId: await semestreId(db, "2026.1") }
      const erro = await recusa(salvarRascunho(ctx, { ...base, cadeirasPresentes: 7 }), "regra")
      expect(erro.message).toContain("já foi concluída")
      // A recusa vem do próprio upsert: a vistoria continua concluída, com as contagens de antes.
      const formulario = await formularioDaVistoria(ctx, base)
      expect(formulario.vistoria?.situacao).toBe("concluida")
      expect(formulario.vistoria?.cadeirasPresentes).not.toBe(7)
      // Descartar não apaga a vistoria concluída.
      await recusa(descartarRascunho(ctx, base), "regra")
      expect((await formularioDaVistoria(ctx, base)).vistoria?.situacao).toBe("concluida")
    })
  })

  it("refuses an inactive room and a closed semester", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      await recusa(
        salvarRascunho(ctx, { salaId: await salaId(db, "BPRI-T-01"), semestreId: await semestreId(db, "2026.2"), cadeirasPresentes: 1 }),
        "regra",
      )
      await recusa(
        salvarRascunho(ctx, { salaId: await salaId(db, "BPRI-1-03"), semestreId: await semestreId(db, "2025.2"), cadeirasPresentes: 1 }),
        "regra",
      )
    })
  })

  it("lists the concluded inspections of a room, newest first, and details one", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const sala = await salaId(db, "BPRI-1-04")
      await concluirVistoria(ctx, { salaId: sala, semestreId: await semestreId(db, "2026.2"), cadeirasPresentes: 30 })
      const { itens, total } = await vistoriasDaSala(ctx, { salaId: sala })
      expect(total).toBe(2)
      expect(itens.map((v) => v.semestre)).toEqual(["2026.2", "2026.1"])
      const detalhe = await detalharVistoria(ctx, { id: itens[1].id })
      expect(detalhe.codigoDaSala).toBe("BPRI-1-04")
      expect(detalhe.itens.length).toBeGreaterThan(0)
    })
  })

  it("lets whoever only reads the Vistoria see it, but not save it", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const base = { salaId: await salaId(db, "BPRI-1-03"), semestreId: await semestreId(db, "2026.2") }
      expect((await formularioDaVistoria(ctx, base)).vistoria).toBeNull()
      await recusa(salvarRascunho(ctx, { ...base, cadeirasPresentes: 40 }), "sem_permissao")
    })
  })
})
