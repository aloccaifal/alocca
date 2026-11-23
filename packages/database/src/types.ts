/**
 * Tipos comuns da camada de acesso a dados.
 *
 * O app usa o driver node-postgres; os testes usam o PGlite. Os dois bancos, e
 * as transações deles, estendem `PgAsyncDatabase` no Drizzle 1.0. Por isso as
 * funções do pacote recebem um `Executor` e servem aos dois.
 */
import type { PgAsyncDatabase, PgAsyncTransaction } from "drizzle-orm/pg-core"

import type { relacoes } from "./relations"

export type Relacoes = typeof relacoes

/** Um banco ou uma transação aberta, de qualquer driver. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- o resultado bruto muda com o driver
export type Executor = PgAsyncDatabase<any, Relacoes>

/** Uma transação aberta, de qualquer driver. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- o resultado bruto muda com o driver
export type Transacao = PgAsyncTransaction<any, Relacoes>

/** Data sem hora, como o PostgreSQL devolve uma coluna `date` em texto: `aaaa-mm-dd`. */
export type Data = string

const FORMATO_DE_DATA = /^\d{4}-\d{2}-\d{2}$/

/** Recusa uma data fora do formato `aaaa-mm-dd`, ou que não existe, antes de ir ao banco. */
export function conferirData(data: string, nome = "data"): Data {
  const instante = new Date(`${data}T00:00:00Z`)
  // 2026-02-30 vira 2026-03-02 no Date: a volta para texto mostra que a data não existe.
  const valida =
    FORMATO_DE_DATA.test(data) && !Number.isNaN(instante.getTime()) && instante.toISOString().startsWith(data)
  if (!valida) throw new TypeError(`${nome} precisa ser uma data válida no formato aaaa-mm-dd: ${data}`)
  return data
}
