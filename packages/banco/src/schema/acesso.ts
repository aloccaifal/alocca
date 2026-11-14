/**
 * Área 7. Divulgação, acesso e histórico (modelo lógico, B15).
 * Prova de conceito: usuario e as tabelas que o Better Auth usa.
 *
 * Os nomes no banco seguem o modelo (português, snake_case). As chaves do
 * objeto (camelCase) são o que o adaptador do Better Auth recebe em `fields`.
 */
import { sql } from "drizzle-orm"
import { boolean, index, integer, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core"

const criadoEm = () => timestamp("criado_em", { withTimezone: true }).notNull().defaultNow()
const atualizadoEm = () => timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow()

/** Usuário do sistema e do Better Auth (B15). */
export const usuario = pgTable(
  "usuario",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    nome: text("nome").notNull(),
    login: text("login").notNull(),
    /** O login como a pessoa digitou; o plugin de nome de usuário do Better Auth exige (displayUsername). */
    loginExibicao: text("login_exibicao"),
    email: text("email").notNull(),
    emailVerificado: boolean("email_verificado").notNull().default(false),
    ramal: text("ramal"),
    ativo: boolean("ativo").notNull().default(true),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    uniqueIndex("usuario_login").on(sql`lower(${t.login})`),
    uniqueIndex("usuario_email").on(sql`lower(${t.email})`),
  ],
)

/** Sessão de entrada (Better Auth). Fora do histórico. */
export const sessao = pgTable(
  "sessao",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
    ip: text("ip"),
    agente: text("agente"),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [index("sessao_usuario_id").on(t.usuarioId)],
)

/** Credencial do usuário (Better Auth). Guarda o hash da senha. Fora do histórico. */
export const conta = pgTable(
  "conta",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    contaId: text("conta_id").notNull(),
    provedorId: text("provedor_id").notNull(),
    senha: text("senha"),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [index("conta_usuario_id").on(t.usuarioId)],
)

/** Códigos de verificação (Better Auth). Fora do histórico. */
export const verificacao = pgTable("verificacao", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  identificador: text("identificador").notNull(),
  valor: text("valor").notNull(),
  expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
  criadoEm: criadoEm(),
  atualizadoEm: atualizadoEm(),
})
