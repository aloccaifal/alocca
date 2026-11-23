/**
 * Fase 4: gravação com autor (`comAutor`), trava das salas e conferência de
 * conflito, no PGlite. A disputa entre duas conexões, que o PGlite não tem,
 * fica no teste do PostgreSQL do Docker (test/postgres).
 */
import { eq, sql } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { bloco } from "../../src/schema"
import { comAutor, ConflitoDeUso, conferirConflito, SalaInexistente, travarSalas } from "../../src/transaction"
import { type Banco, recusa } from "../support"
import { bancoComDadosDeExemplo } from "../rules/example"

let banco: Banco

beforeAll(async () => {
  banco = await bancoComDadosDeExemplo()
  // Os dados de exemplo deixam o usuário 1 como autor da sessão. Aqui o autor
  // sai, para provar que é o comAutor que o informa.
  await banco.cliente.exec(`select set_config('app.usuario_id', '', false)`)
})

afterAll(async () => {
  await banco.cliente.close()
})

const historicoDoBloco = (sigla: string) =>
  banco.cliente.query<{ usuario_id: number; acao: string; detalhe: string | null }>(
    `select h.usuario_id, h.acao, h.detalhe from registro_historico h
      where h.entidade = 'bloco' and h.depois->>'sigla' = $1 order by h.id`,
    [sigla],
  )

describe("comAutor", () => {
  it("grava com o autor no histórico", async () => {
    await comAutor(banco.db, 1, (tx) => tx.insert(bloco).values({ sigla: "BA", nome: "Bloco A" }))

    const { rows } = await historicoDoBloco("BA")
    expect(rows).toEqual([{ usuario_id: 1, acao: "inclusao", detalhe: null }])
  })

  it("grava o detalhe, quando informado", async () => {
    await comAutor(banco.db, 1, (tx) => tx.insert(bloco).values({ sigla: "BB", nome: "Bloco B" }), {
      detalhe: "Importação da planilha de blocos",
    })

    const { rows } = await historicoDoBloco("BB")
    expect(rows[0].detalhe).toBe("Importação da planilha de blocos")
  })

  it("a transação aninhada sem detalhe grava o da transação de fora, e o detalhe não passa para a seguinte", async () => {
    await comAutor(
      banco.db,
      1,
      (tx) => comAutor(tx, 1, (dentro) => dentro.insert(bloco).values({ sigla: "BIA", nome: "Bloco Importado A" })),
      { detalhe: "Importação por planilha: blocos e salas" },
    )
    await comAutor(banco.db, 1, (tx) => tx.insert(bloco).values({ sigla: "BIB", nome: "Bloco Importado B" }))

    expect((await historicoDoBloco("BIA")).rows[0].detalhe).toBe("Importação por planilha: blocos e salas")
    expect((await historicoDoBloco("BIB")).rows[0].detalhe).toBeNull()
  })

  it("a aninhada com detalhe próprio devolve o de fora para a irmã seguinte, na mesma transação", async () => {
    await comAutor(
      banco.db,
      1,
      async (tx) => {
        await comAutor(tx, 1, (dentro) => dentro.insert(bloco).values({ sigla: "BIC", nome: "Bloco Importado C" }), { detalhe: "Sala de referência" })
        await comAutor(tx, 1, (dentro) => dentro.insert(bloco).values({ sigla: "BID", nome: "Bloco Importado D" }))
      },
      { detalhe: "Importação por planilha: blocos e salas" },
    )
    await comAutor(banco.db, 1, async (tx) => {
      await comAutor(tx, 1, (dentro) => dentro.insert(bloco).values({ sigla: "BIE", nome: "Bloco Importado E" }), { detalhe: "Sala de referência" })
      await comAutor(tx, 1, (dentro) => dentro.insert(bloco).values({ sigla: "BIF", nome: "Bloco Importado F" }))
    })

    expect((await historicoDoBloco("BIC")).rows[0].detalhe).toBe("Sala de referência")
    expect((await historicoDoBloco("BID")).rows[0].detalhe).toBe("Importação por planilha: blocos e salas")
    expect((await historicoDoBloco("BIE")).rows[0].detalhe).toBe("Sala de referência")
    expect((await historicoDoBloco("BIF")).rows[0].detalhe).toBeNull()
  })

  it("o autor vale só dentro da transação", async () => {
    await comAutor(banco.db, 1, async () => {})
    await recusa(banco.db.insert(bloco).values({ sigla: "BC", nome: "Bloco C" }), "sem usuário")
  })

  it("um erro dentro da transação desfaz tudo o que ela gravou", async () => {
    await expect(
      comAutor(banco.db, 1, async (tx) => {
        await tx.insert(bloco).values({ sigla: "BD", nome: "Bloco D" })
        throw new Error("falhou depois de gravar")
      }),
    ).rejects.toThrow("falhou depois de gravar")

    expect(await banco.db.select().from(bloco).where(eq(bloco.sigla, "BD"))).toEqual([])
  })

  it("recusa autor que não é um id de usuário", async () => {
    for (const autor of [0, -1, 1.5, Number.NaN]) {
      await expect(comAutor(banco.db, autor, async () => {})).rejects.toThrow(TypeError)
    }
  })

  it("devolve o que a gravação devolve", async () => {
    const [gravado] = await comAutor(banco.db, 1, (tx) =>
      tx.insert(bloco).values({ sigla: "BE", nome: "Bloco E" }).returning({ id: bloco.id }),
    )
    expect(gravado.id).toBeGreaterThan(1)
  })
})

describe("travarSalas", () => {
  it("trava em ordem de id e sem repetir", async () => {
    const travadas = await comAutor(banco.db, 1, (tx) => travarSalas(tx, [3, 1, 3]))
    expect(travadas).toEqual([1, 3])
  })

  it("trava as linhas das salas até o fim da transação", async () => {
    await comAutor(banco.db, 1, async (tx) => {
      await travarSalas(tx, [2])
      const { rows } = await tx.execute<{ travadas: number }>(sql`
        select count(*)::int as travadas from pg_locks
         where locktype = 'transactionid' and pid = pg_backend_pid() and mode = 'ExclusiveLock'`)
      // Com a linha travada para alteração, a transação já tem um id próprio.
      expect(rows[0].travadas).toBe(1)
    })
  })

  it("recusa sala que não existe", async () => {
    const tentativa = comAutor(banco.db, 1, (tx) => travarSalas(tx, [1, 98, 99]))
    await expect(tentativa).rejects.toBeInstanceOf(SalaInexistente)
    await expect(tentativa).rejects.toMatchObject({ salaIds: [98, 99] })
  })
})

describe("conferirConflito", () => {
  // Quarta 29/04: a Física da 912C (aula 1) ocupa a BPRI-1-24 (sala 3) na 2ª aula da manhã (faixa 2).
  const quarta = { salaId: 3, data: "2026-04-29" }

  it("acusa o uso que já está na sala, data e faixa", async () => {
    const tentativa = comAutor(banco.db, 1, async (tx) => {
      await travarSalas(tx, [3])
      await conferirConflito(tx, { ...quarta, faixaIds: [1, 2] })
    })
    await expect(tentativa).rejects.toBeInstanceOf(ConflitoDeUso)
    await expect(tentativa).rejects.toMatchObject({
      regra: "RN31",
      conflitos: [{ data: "2026-04-29", faixaHorarioId: 2, tipo: "aula", referenciaId: 1 }],
    })
  })

  it("deixa passar faixa livre", async () => {
    await comAutor(banco.db, 1, (tx) => conferirConflito(tx, { ...quarta, faixaIds: [1, 3] }))
  })

  it("ignora o uso do próprio registro que está sendo alterado", async () => {
    await comAutor(banco.db, 1, (tx) =>
      conferirConflito(tx, { ...quarta, faixaIds: [2], ignorar: [{ tipo: "aula", referenciaId: 1 }] }),
    )
  })

  it("recusa data que não existe", async () => {
    await expect(
      comAutor(banco.db, 1, (tx) => conferirConflito(tx, { salaId: 3, data: "2026-02-30", faixaIds: [1] })),
    ).rejects.toThrow(TypeError)
  })
})
