/**
 * Formulário de vistoria para impressão (UC26; RF016): por bloco, com as salas
 * ativas por andar, os itens do formulário e os valores da última vistoria
 * concluída de cada sala.
 */
import { type Executor, schema } from "@aloca/database"
import { and, desc, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { tirarItemDoFormulario } from "../../src/inspection/catalog"
import { concluirVistoria, formularioDaVistoria } from "../../src/inspection/inspections"
import { gerarFormularioDeVistoria, montarFormulario } from "../../src/inspection/printed-form"
import { incluirBloco } from "../../src/registry/blocks"
import { desativarSala } from "../../src/registry/rooms"
import type { EntradaInvalida } from "../../src/errors"
import { comArquivos } from "../files-support"
import { fixarHoje, recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()
fixarHoje()

async function idDe(db: Executor, tabela: "semestre" | "sala" | "bloco", valor: string) {
  const coluna = tabela === "semestre" ? schema.semestre.codigo : tabela === "bloco" ? schema.bloco.sigla : schema.sala.codigo
  const t = schema[tabela]
  const [linha] = await db.select({ id: t.id }).from(t).where(eq(coluna, valor))
  return linha.id
}

describe("formulário de vistoria (UC26; RF016)", () => {
  it("lists the active rooms of the block by floor, with the catalog items in order", async () => {
    await emTransacao(async (db) => {
      const f = await montarFormulario(db, { semestreId: await idDe(db, "semestre", "2026.2"), blocoId: await idDe(db, "bloco", "BPRI") })
      expect(f.bloco).toEqual({ sigla: "BPRI", nome: "Bloco Principal" })
      expect(f.semestre).toBe("2026.2")
      expect(f.andares.map((a) => a.andar)).toEqual([0, 1, 2])
      const codigos = f.andares.flatMap((a) => a.salas.map((s) => s.codigo))
      expect(f.andares[0].salas.map((s) => s.codigo)).toEqual(["BPRI-T-05"])
      expect(codigos.slice(1)).toEqual([...codigos.slice(1)].sort((a, b) => a.localeCompare(b)))
      // A sala desativada sai do formulário.
      expect(codigos).not.toContain("BPRI-T-01")

      const itens = await db
        .select({ nome: schema.itemVistoria.nome })
        .from(schema.itemVistoria)
        .where(eq(schema.itemVistoria.noFormulario, true))
        .orderBy(schema.itemVistoria.ordem)
      expect(f.itens).toEqual(itens.map((i) => i.nome))
      for (const sala of f.andares.flatMap((a) => a.salas)) expect(sala.itens.map((i) => i.nome)).toEqual(f.itens)
    })
  })

  it("brings the values of the last completed inspection of each room (RN09)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestreId = await idDe(db, "semestre", "2026.2")
      const salaId = await idDe(db, "sala", "BPRI-1-04")
      const atual = await formularioDaVistoria(ctx, { salaId, semestreId: await idDe(db, "semestre", "2026.1") })
      const [ultima] = await db
        .select()
        .from(schema.vistoria)
        .where(and(eq(schema.vistoria.salaId, salaId), eq(schema.vistoria.situacao, "concluida")))
        .orderBy(desc(schema.vistoria.concluidaEm))
      expect(ultima).toBeDefined()

      const f = await montarFormulario(db, { semestreId, blocoId: await idDe(db, "bloco", "BPRI") })
      const sala = f.andares.flatMap((a) => a.salas).find((s) => s.codigo === "BPRI-1-04")!
      expect(sala.cadeiras).toEqual({ totalPresente: ultima.cadeirasPresentes, comProblema: ultima.cadeirasComProblema })
      expect(sala.vistoriaAnterior?.data).toBe(ultima.data)
      expect(atual.itens.length).toBeGreaterThan(0)

      // Concluir uma vistoria nova muda os valores do formulário.
      await concluirVistoria(ctx, {
        salaId,
        semestreId,
        data: "2026-11-20",
        cadeirasPresentes: 41,
        cadeirasComProblema: 3,
        cadeirasNaoVerificadas: 0,
        itens: [{ itemVistoriaId: atual.itens[0].id, totalPresente: 2, comProblema: 1, naoVerificados: 0, problema: "Lâmpada queimada" }],
      })
      const depois = (await montarFormulario(db, { semestreId, blocoId: await idDe(db, "bloco", "BPRI") })).andares
        .flatMap((a) => a.salas)
        .find((s) => s.codigo === "BPRI-1-04")!
      expect(depois.vistoriaAnterior).toEqual({ semestre: "2026.2", data: "2026-11-20" })
      expect(depois.cadeiras).toEqual({ totalPresente: 41, comProblema: 3 })
      expect(depois.itens[0]).toEqual({ nome: atual.itens[0].nome, anterior: { totalPresente: 2, comProblema: 1 } })
      // O item que não foi contado nessa vistoria a sala não tinha.
      expect(depois.itens.slice(1).every((i) => i.anterior === null)).toBe(true)
    })
  })

  it("leaves out the items taken out of the form", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const [item] = await db.select().from(schema.itemVistoria).where(eq(schema.itemVistoria.noFormulario, true)).orderBy(schema.itemVistoria.ordem)
      await tirarItemDoFormulario(ctx, { id: item.id })
      const f = await montarFormulario(db, { semestreId: await idDe(db, "semestre", "2026.2"), blocoId: await idDe(db, "bloco", "BQUI") })
      expect(f.itens).not.toContain(item.nome)
    })
  })

  it("sends the form to the PDF converter, portrait, to fill in by hand", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "joana.prado"))
      const arquivo = await gerarFormularioDeVistoria(ctx, { semestreId: await idDe(db, "semestre", "2026.2"), blocoId: await idDe(db, "bloco", "BQUI") })
      expect(arquivo).toMatchObject({ nome: "formulario_vistoria_bqui_2026.2.pdf", tipo: "application/pdf" })
      const html = ctx.pdf.gerados[0]
      expect(html).toContain("@page { size: A4 portrait")
      expect(html).toContain("Formulário de vistoria · Bloco de Química")
      expect(html).toContain("BQUI-1-08")
      expect(html).toContain("Responsável:")
    })
  })

  it("refuses a block without active rooms and unknown ids", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "paulo.lima"))
      const semestreId = await idDe(db, "semestre", "2026.2")
      const bloco = await incluirBloco(ctx, { sigla: "BNOV", nome: "Bloco Novo" })
      await recusa(gerarFormularioDeVistoria(ctx, { semestreId, blocoId: bloco.id }), "regra")
      await recusa(gerarFormularioDeVistoria(ctx, { semestreId, blocoId: 999 }), "nao_encontrado")
      await recusa(gerarFormularioDeVistoria(ctx, { semestreId: 999, blocoId: bloco.id }), "nao_encontrado")
      await desativarSala(ctx, { id: await idDe(db, "sala", "BQUI-1-08") })
      const f = await montarFormulario(db, { semestreId, blocoId: await idDe(db, "bloco", "BQUI") })
      expect(f.andares.flatMap((a) => a.salas.map((s) => s.codigo))).not.toContain("BQUI-1-08")
    })
  })

  it("asks for the block, and for permission to see inspections", async () => {
    await emTransacao(async (db) => {
      const ctx = comArquivos(await contextoDe(db, "marina.costa"))
      const semestreId = await idDe(db, "semestre", "2026.2")
      const erro = (await recusa(gerarFormularioDeVistoria(ctx, { semestreId } as never), "entrada_invalida")) as EntradaInvalida
      expect(Object.keys(erro.campos)).toEqual(["blocoId"])
      // Quem só consulta a vistoria gera o formulário.
      expect((await gerarFormularioDeVistoria(ctx, { semestreId, blocoId: await idDe(db, "bloco", "BQUI") })).tipo).toBe("application/pdf")
      const semAcesso = { ...ctx, permissoes: { ...ctx.permissoes, vistoria: "sem_acesso" as const } }
      await recusa(gerarFormularioDeVistoria(semAcesso, { semestreId, blocoId: await idDe(db, "bloco", "BQUI") }), "sem_permissao")
    })
  })
})
