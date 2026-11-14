/**
 * Colunas que se repetem em quase todas as tabelas.
 *
 * Convenção do schema (plano do banco, fase 1):
 * - nomes de tabela, coluna, chave e índice iguais aos do `03-esquema.sql` da
 *   modelagem, em português e `snake_case`, sempre escritos por extenso;
 * - no TypeScript, as propriedades ficam em `camelCase`;
 * - os nomes de chave estrangeira, `unique` e `check` são os que o PostgreSQL
 *   daria sozinho ao `03-esquema.sql`, para a conferência da fase 2 dar zero.
 */
import { integer, timestamp } from "drizzle-orm/pg-core"

/** Chave numérica gerada pelo banco (`generated always as identity`). */
export const id = () => integer("id").primaryKey().generatedAlwaysAsIdentity()

/** Data e hora com fuso (`timestamptz`), devolvida como `Date`. */
export const momento = (nome: string) => timestamp(nome, { withTimezone: true })

/** Quando a linha foi incluída. */
export const criadoEm = () => momento("criado_em").notNull().defaultNow()

/** Quando a linha foi alterada pela última vez. O gatilho `tocar_atualizado_em` mantém. */
export const atualizadoEm = () => momento("atualizado_em").notNull().defaultNow()
