/** Limite da sobra de cadeiras (RF052, RN26): ler e alterar o percentual da configuração. */
import { comAutor, schema } from "@aloca/database"
import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { incluirTurma, listarTurmas, registrarEstimativa } from "../../src/allocation/classes"
import { alocarSalaDeReferencia } from "../../src/allocation/reference-room"
import { alterarLimiteDaSobra, limiteDaSobra } from "../../src/allocation/settings"
import { recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

describe("limite da sobra de cadeiras", () => {
  it("lê o percentual da configuração e grava o novo", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const [config] = await db.select().from(schema.configuracao)
      expect(await limiteDaSobra(ctx, undefined)).toEqual({ percentual: Math.round(config.limiteSobraCadeiras * 100) })

      expect(await alterarLimiteDaSobra(ctx, { percentual: 30 })).toEqual({ percentual: 30 })
      expect(await limiteDaSobra(ctx, undefined)).toEqual({ percentual: 30 })
      expect((await db.select().from(schema.configuracao))[0].limiteSobraCadeiras).toBe(0.3)
    })
  })

  it("cria a linha da configuração se ela não existir", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await db.delete(schema.configuracao)
      expect(await limiteDaSobra(ctx, undefined)).toEqual({ percentual: 50 })
      expect(await alterarLimiteDaSobra(ctx, { percentual: 40 })).toEqual({ percentual: 40 })
    })
  })

  it("recusa fora de 10 a 90 e o número quebrado", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      for (const percentual of [9, 91, 33.5]) {
        const erro = await recusa(alterarLimiteDaSobra(ctx, { percentual }), "entrada_invalida")
        expect(Object.keys((erro as unknown as { campos: Record<string, string[]> }).campos)).toEqual(["percentual"])
      }
    })
  })

  it("quem só consulta a alocação não altera o limite", async () => {
    await emTransacao(async (db) => {
      await recusa(alterarLimiteDaSobra(await contextoDe(db, "joana.prado"), { percentual: 30 }), "sem_permissao")
    })
  })

  it("RF052: com o limite em 50%, a turma de 20 alunos numa sala de 60 cadeiras tem sobra de cadeiras; em 30%, não", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const [semestre] = await db.select().from(schema.semestre).where(eq(schema.semestre.codigo, "2026.2"))
      const [curso] = await db.select().from(schema.curso).where(eq(schema.curso.sigla, "DS"))
      const [sala] = await db.select().from(schema.sala).where(eq(schema.sala.codigo, "BPRI-1-24"))
      // A capacidade sai das cadeiras em condições da vistoria (RN09): 60 na BPRI-1-24.
      await comAutor(db, ctx.usuario.id, (tx) =>
        tx.update(schema.vistoria).set({ cadeirasPresentes: 60, cadeirasComProblema: 0, cadeirasNaoVerificadas: 0 }).where(eq(schema.vistoria.salaId, sala.id)),
      )
      const turma = await incluirTurma(ctx, { semestreId: semestre.id, cursoId: curso.id, turnoId: 1, nome: "941C" })
      await registrarEstimativa(ctx, { modo: "direta", turmaId: turma.id, alunos: 20 })
      await alocarSalaDeReferencia(ctx, { turmaId: turma.id, salaId: sala.id, confirmarCapacidade: true })
      const daLista = async () => (await listarTurmas(ctx, { semestreId: semestre.id })).itens.find((t) => t.id === turma.id)!

      await alterarLimiteDaSobra(ctx, { percentual: 50 })
      expect(await daLista()).toMatchObject({ quantidadeConsiderada: 20, salaReferencia: { codigo: "BPRI-1-24", capacidade: 60 }, situacao: "sobra_de_cadeiras" })
      // 20 alunos não ficam abaixo de 30% de 60 (18): a situação segue o valor gravado.
      await alterarLimiteDaSobra(ctx, { percentual: 30 })
      expect((await daLista()).situacao).toBe("alocada")
    })
  })
})
