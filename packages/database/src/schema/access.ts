/**
 * Área 7. Divulgação, acesso e histórico (modelo lógico, seção 7).
 * Versões do mapa de salas, usuários, papéis, permissões, registro do histórico
 * e as tabelas que o Better Auth usa.
 *
 * `usuario` é também a tabela de usuários do Better Auth (B15). As chaves do
 * objeto (camelCase) são o que o adaptador recebe em `fields`.
 *
 * Fica na migração `regras`, porque o Drizzle não descreve: a função
 * `registrar_historico` e os gatilhos de histórico de todas as tabelas de
 * negócio (RNF013).
 */
import { sql } from "drizzle-orm"
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core"

import { sala } from "./campus"
import { atualizadoEm, criadoEm, id, momento } from "./common"
import { acaoHistorico, areaSistema, nivelPermissao } from "./enums"
import { semestre, turno } from "./time"

// ---------------------------------------------------------------------------
// Acesso
// ---------------------------------------------------------------------------

/** Usuário do sistema e do Better Auth (B15). Login e e-mail únicos sem diferença de caixa. */
export const usuario = pgTable(
  "usuario",
  {
    id: id(),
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

/** Papel de acesso, como Coordenação do D.A.A. */
export const papel = pgTable("papel", {
  id: id(),
  nome: text("nome").notNull().unique(),
  descricao: text("descricao"),
  criadoEm: criadoEm(),
  atualizadoEm: atualizadoEm(),
})

/** Nível de acesso de um papel numa área do sistema. */
export const permissao = pgTable(
  "permissao",
  {
    papelId: integer("papel_id")
      .notNull()
      .references(() => papel.id, { name: "permissao_papel_id_fkey", onDelete: "cascade" }),
    area: areaSistema("area").notNull(),
    nivel: nivelPermissao("nivel").notNull().default("sem_acesso"),
  },
  (t) => [primaryKey({ name: "permissao_pkey", columns: [t.papelId, t.area] })],
)

/** Papéis de cada usuário. */
export const usuarioPapel = pgTable(
  "usuario_papel",
  {
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuario.id, { name: "usuario_papel_usuario_id_fkey", onDelete: "cascade" }),
    papelId: integer("papel_id")
      .notNull()
      .references(() => papel.id, { name: "usuario_papel_papel_id_fkey", onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ name: "usuario_papel_pkey", columns: [t.usuarioId, t.papelId] }),
    index("usuario_papel_papel_id_idx").on(t.papelId),
  ],
)

// ---------------------------------------------------------------------------
// Divulgação
// ---------------------------------------------------------------------------

/** Versão divulgada do mapa de salas do semestre. */
export const versaoMapa = pgTable(
  "versao_mapa",
  {
    id: id(),
    semestreId: integer("semestre_id")
      .notNull()
      .references(() => semestre.id, { name: "versao_mapa_semestre_id_fkey" }),
    numero: integer("numero").notNull(),
    divulgadaEm: momento("divulgada_em").notNull().defaultNow(),
    divulgadaPor: integer("divulgada_por")
      .notNull()
      .references(() => usuario.id, { name: "versao_mapa_divulgada_por_fkey" }),
    observacao: text("observacao"),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    check("versao_mapa_numero_check", sql`${t.numero} > 0`),
    unique("versao_mapa_semestre_id_numero_key").on(t.semestreId, t.numero),
    index("versao_mapa_divulgada_por_idx").on(t.divulgadaPor),
  ],
)

/** O que a versão divulgada mostrava em cada sala e turno. */
export const versaoMapaItem = pgTable(
  "versao_mapa_item",
  {
    versaoMapaId: integer("versao_mapa_id")
      .notNull()
      .references(() => versaoMapa.id, { name: "versao_mapa_item_versao_mapa_id_fkey", onDelete: "cascade" }),
    salaId: integer("sala_id")
      .notNull()
      .references(() => sala.id, { name: "versao_mapa_item_sala_id_fkey" }),
    turnoId: smallint("turno_id")
      .notNull()
      .references(() => turno.id, { name: "versao_mapa_item_turno_id_fkey" }),
    conteudo: text("conteudo").notNull(),
  },
  (t) => [
    primaryKey({ name: "versao_mapa_item_pkey", columns: [t.versaoMapaId, t.salaId, t.turnoId] }),
    index("versao_mapa_item_sala_id_idx").on(t.salaId),
    index("versao_mapa_item_turno_id_idx").on(t.turnoId),
  ],
)

// ---------------------------------------------------------------------------
// Histórico (RNF013)
// ---------------------------------------------------------------------------

/**
 * Uma linha por inclusão, alteração ou exclusão nas tabelas de negócio, gravada
 * pelo gatilho `registrar_historico`. A aplicação não grava aqui direto.
 */
export const registroHistorico = pgTable(
  "registro_historico",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    em: momento("em").notNull().defaultNow(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuario.id, { name: "registro_historico_usuario_id_fkey" }),
    entidade: text("entidade").notNull(),
    /** Chave da linha alterada; nas chaves compostas, os valores separados por dois-pontos. */
    registroId: text("registro_id").notNull(),
    acao: acaoHistorico("acao").notNull(),
    antes: jsonb("antes").$type<Record<string, unknown>>(),
    depois: jsonb("depois").$type<Record<string, unknown>>(),
    detalhe: text("detalhe"),
  },
  (t) => [
    index("registro_historico_entidade_registro_id_idx").on(t.entidade, t.registroId),
    // nullsFirst: é o padrão do PostgreSQL para desc; sem ele, o Drizzle Kit escreve NULLS LAST.
    index("registro_historico_usuario_id_em_idx").on(t.usuarioId, t.em.desc().nullsFirst()),
  ],
)

// ---------------------------------------------------------------------------
// Autenticação (Better Auth). Não estão no 03-esquema.sql e ficam fora do histórico.
// ---------------------------------------------------------------------------

/**
 * Sessão de entrada. Sem o IP e o navegador que o Better Auth guarda por
 * padrão: do usuário, o sistema guarda só nome, vínculo e contato
 * institucional (RNF015). O `auth.ts` deixa os dois campos de fora.
 */
export const sessao = pgTable(
  "sessao",
  {
    id: id(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuario.id, { name: "sessao_usuario_id_fkey", onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiraEm: momento("expira_em").notNull(),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [index("sessao_usuario_id_idx").on(t.usuarioId)],
)

/** Credencial do usuário. Guarda o hash da senha. */
export const conta = pgTable(
  "conta",
  {
    id: id(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuario.id, { name: "conta_usuario_id_fkey", onDelete: "cascade" }),
    contaId: text("conta_id").notNull(),
    provedorId: text("provedor_id").notNull(),
    senha: text("senha"),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [index("conta_usuario_id_idx").on(t.usuarioId)],
)

/** Códigos de verificação. */
export const verificacao = pgTable("verificacao", {
  id: id(),
  identificador: text("identificador").notNull(),
  valor: text("valor").notNull(),
  expiraEm: momento("expira_em").notNull(),
  criadoEm: criadoEm(),
  atualizadoEm: atualizadoEm(),
})

export type Usuario = typeof usuario.$inferSelect
export type NovoUsuario = typeof usuario.$inferInsert
export type Papel = typeof papel.$inferSelect
export type NovoPapel = typeof papel.$inferInsert
export type Permissao = typeof permissao.$inferSelect
export type NovaPermissao = typeof permissao.$inferInsert
export type UsuarioPapel = typeof usuarioPapel.$inferSelect
export type NovoUsuarioPapel = typeof usuarioPapel.$inferInsert
export type VersaoMapa = typeof versaoMapa.$inferSelect
export type NovaVersaoMapa = typeof versaoMapa.$inferInsert
export type VersaoMapaItem = typeof versaoMapaItem.$inferSelect
export type NovoVersaoMapaItem = typeof versaoMapaItem.$inferInsert
export type RegistroHistorico = typeof registroHistorico.$inferSelect
export type Sessao = typeof sessao.$inferSelect
export type Conta = typeof conta.$inferSelect
export type Verificacao = typeof verificacao.$inferSelect
