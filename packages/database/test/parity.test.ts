/**
 * Conferência com o modelo (plano do banco, fase 2): as migrações criam o mesmo
 * banco que o `03-esquema.sql` da modelagem.
 *
 * Os dois bancos sobem no PGlite, um com a cópia do SQL (`reference/`) e outro
 * com as migrações. Depois, o catálogo do PostgreSQL dos dois é comparado parte
 * por parte. Só as tabelas do Better Auth, que o modelo não tem, ficam de fora.
 */
import { readFileSync } from "node:fs"

import type { PGlite } from "@electric-sql/pglite"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { type Banco, bancoDeTeste, clienteDeTeste } from "./support"

const SQL_DO_MODELO = readFileSync(new URL("./reference/03-esquema.sql", import.meta.url), "utf8")

/** Tabelas do Better Auth: estão no schema, mas não no modelo (B15). */
const SO_NO_SCHEMA = new Set(["sessao", "conta", "verificacao"])

/** Objetos que a extensão btree_gist cria no schema public ficam de fora das funções. */
const SEM_EXTENSAO = `not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`

/** Cada parte do catálogo comparada. A coluna `tabela`, quando há, filtra as tabelas do Better Auth. */
const PARTES: Record<string, string> = {
  colunas: `
    select c.relname as tabela, a.attnum as posicao, a.attname as coluna,
           format_type(a.atttypid, a.atttypmod) as tipo, a.attnotnull as obrigatoria,
           pg_get_expr(d.adbin, d.adrelid) as padrao, a.attidentity as identidade, a.attgenerated as gerada
      from pg_attribute a
      join pg_class c on c.oid = a.attrelid
      left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
       and a.attnum > 0 and not a.attisdropped
     order by 1, 2`,
  restricoes: `
    select conrelid::regclass::text as tabela, conname as nome, contype as tipo,
           pg_get_constraintdef(oid) as definicao
      from pg_constraint
     where connamespace = 'public'::regnamespace and conrelid <> 0
     order by 1, 2`,
  indices: `
    select tablename as tabela, indexname as nome, indexdef as definicao
      from pg_indexes where schemaname = 'public' order by 1, 2`,
  sequencias: `
    select replace(sequencename, '_id_seq', '') as tabela, sequencename as nome, data_type::text as tipo,
           start_value, min_value, max_value, increment_by, cycle, cache_size
      from pg_sequences where schemaname = 'public' order by 2`,
  enums: `
    select t.typname as nome, array_agg(e.enumlabel order by e.enumsortorder) as valores
      from pg_type t join pg_enum e on e.enumtypid = t.oid
     group by 1 order by 1`,
  funcoes: `
    select p.proname as nome, pg_get_function_identity_arguments(p.oid) as argumentos,
           pg_get_functiondef(p.oid) as definicao
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace and ${SEM_EXTENSAO}
     order by 1, 2`,
  visoes: `
    select viewname as nome, definition as definicao from pg_views where schemaname = 'public' order by 1`,
  gatilhos: `
    select tgrelid::regclass::text as tabela, tgname as nome, pg_get_triggerdef(oid) as definicao
      from pg_trigger where not tgisinternal order by 1, 2`,
  extensoes: `
    select extname as nome from pg_extension order by 1`,
  dadosFixos: `
    select 'turno' as tabela, to_jsonb(t) as linha from turno t
    union all
    select 'configuracao', to_jsonb(c) from configuracao c
    order by 1, 2`,
}

type Retrato = Record<string, Record<string, unknown>[]>

async function retrato(cliente: PGlite): Promise<Retrato> {
  const resultado: Retrato = {}
  for (const [parte, consulta] of Object.entries(PARTES)) {
    const { rows } = await cliente.query<Record<string, unknown>>(consulta)
    resultado[parte] = rows.filter((linha) => !SO_NO_SCHEMA.has(String(linha.tabela)))
  }
  return resultado
}

describe("paridade com o 03-esquema.sql da modelagem", () => {
  let modelo: PGlite
  let migrado: Banco
  let doModelo: Retrato
  let dasMigracoes: Retrato

  beforeAll(async () => {
    modelo = clienteDeTeste()
    await modelo.exec(SQL_DO_MODELO)
    migrado = await bancoDeTeste()
    doModelo = await retrato(modelo)
    dasMigracoes = await retrato(migrado.cliente)
  })

  afterAll(async () => {
    await modelo.close()
    await migrado.cliente.close()
  })

  it("as migrações criam as 39 tabelas do modelo, e só elas além das do Better Auth", async () => {
    const { rows } = await migrado.cliente.query<{ tabela: string }>(
      "select tablename as tabela from pg_tables where schemaname = 'public'",
    )
    const doBetterAuth = rows.filter((r) => SO_NO_SCHEMA.has(r.tabela))
    expect(doBetterAuth).toHaveLength(SO_NO_SCHEMA.size)
    // A parte `colunas` lista tabelas e visões: 39 tabelas e 5 visões no modelo.
    expect(new Set(doModelo.colunas.map((c) => c.tabela)).size).toBe(39 + 5)
  })

  it.each(Object.keys(PARTES))("%s iguais", (parte) => {
    expect(doModelo[parte].length).toBeGreaterThan(0)
    expect(dasMigracoes[parte]).toEqual(doModelo[parte])
  })
})
