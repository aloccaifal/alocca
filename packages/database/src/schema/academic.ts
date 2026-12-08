/**
 * Área 2. Estrutura acadêmica e horário oficial (modelo lógico, seção 2).
 * Cursos, disciplinas, docentes, turmas, versões do horário oficial e aulas.
 *
 * Fica na migração `regras`, porque o Drizzle não descreve: as visões de
 * quantidade de alunos e de aula fora da sala (ver `views.ts`). Os índices
 * por `chave_texto(nome)` precisam da função criada na migração `base`.
 */
import { sql, type AnyColumn } from "drizzle-orm"
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core"

import { usuario } from "./access"
import { bloco, sala } from "./campus"
import { atualizadoEm, criadoEm, id, momento } from "./common"
import { cursoSituacao, formatoImportacao, nivelEnsino, turmaOrigemCadastro } from "./enums"
import { faixaHorario, semestre, turno } from "./time"

/** Chave de comparação de nomes: sem acento, sem caixa e com espaços simples (B11). */
const chaveTexto = (coluna: AnyColumn) => sql`chave_texto(${coluna})`

/** Curso, com o bloco de referência das suas turmas. */
export const curso = pgTable(
  "curso",
  {
    id: id(),
    sigla: text("sigla").notNull().unique(),
    nome: text("nome").notNull(),
    nivel: nivelEnsino("nivel").notNull(),
    situacao: cursoSituacao("situacao").notNull().default("ativo"),
    blocoReferenciaId: integer("bloco_referencia_id").references(() => bloco.id, {
      name: "curso_bloco_referencia_id_fkey",
    }),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [index("curso_bloco_referencia_id_idx").on(t.blocoReferenciaId)],
)

/** Disciplina do curso. Nome único no curso, sem diferença de acento e caixa (RF024). */
export const disciplina = pgTable(
  "disciplina",
  {
    id: id(),
    cursoId: integer("curso_id")
      .notNull()
      .references(() => curso.id, { name: "disciplina_curso_id_fkey" }),
    nome: text("nome").notNull(),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [uniqueIndex("disciplina_nome_no_curso").on(t.cursoId, chaveTexto(t.nome))],
)

/** Disciplina que não usa a sala de referência da turma, como Educação Física (decisão 13). */
export const disciplinaForaDaSala = pgTable(
  "disciplina_fora_da_sala",
  {
    id: id(),
    nome: text("nome").notNull(),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [uniqueIndex("disciplina_fora_nome").on(chaveTexto(t.nome))],
)

/** Docente, como aparece no horário oficial. */
export const docente = pgTable(
  "docente",
  {
    id: id(),
    nome: text("nome").notNull(),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [uniqueIndex("docente_nome").on(chaveTexto(t.nome))],
)

/** Turma do semestre. Nome único no semestre, sem diferença de caixa (RN07). */
export const turma = pgTable(
  "turma",
  {
    id: id(),
    semestreId: integer("semestre_id")
      .notNull()
      .references(() => semestre.id, { name: "turma_semestre_id_fkey" }),
    cursoId: integer("curso_id")
      .notNull()
      .references(() => curso.id, { name: "turma_curso_id_fkey" }),
    turnoId: smallint("turno_id")
      .notNull()
      .references(() => turno.id, { name: "turma_turno_id_fkey" }),
    nome: text("nome").notNull(),
    origemCadastro: turmaOrigemCadastro("origem_cadastro").notNull(),
    deIngresso: boolean("de_ingresso").notNull().default(false),
    reoferta: boolean("reoferta").notNull().default(false),
    vagasOfertadas: integer("vagas_ofertadas"),
    /** Turma do semestre anterior de onde vêm os alunos, para a estimativa. */
    turmaOrigemId: integer("turma_origem_id").references((): AnyPgColumn => turma.id, {
      name: "turma_turma_origem_id_fkey",
    }),
    aprovadosTurmaOrigem: integer("aprovados_turma_origem"),
    repetentesNoAno: integer("repetentes_no_ano"),
    estimativaAlunos: integer("estimativa_alunos"),
    salaReferenciaId: integer("sala_referencia_id").references(() => sala.id, {
      name: "turma_sala_referencia_id_fkey",
    }),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    check("turma_vagas_ofertadas_check", sql`${t.vagasOfertadas} >= 0`),
    check("turma_aprovados_turma_origem_check", sql`${t.aprovadosTurmaOrigem} >= 0`),
    check("turma_repetentes_no_ano_check", sql`${t.repetentesNoAno} >= 0`),
    check("turma_estimativa_alunos_check", sql`${t.estimativaAlunos} >= 0`),
    check("turma_check", sql`${t.turmaOrigemId} <> ${t.id}`),
    uniqueIndex("turma_nome_no_semestre").on(t.semestreId, sql`lower(${t.nome})`),
    index("turma_curso_id_idx").on(t.cursoId),
    index("turma_turno_id_idx").on(t.turnoId),
    index("turma_turma_origem_id_idx").on(t.turmaOrigemId),
    index("turma_sala_referencia_id_idx").on(t.salaReferenciaId),
  ],
)

/** Disciplina cursada por uma turma, com a quantidade de alunos quando conhecida (RN15). */
export const disciplinaTurma = pgTable(
  "disciplina_turma",
  {
    id: id(),
    turmaId: integer("turma_id")
      .notNull()
      .references(() => turma.id, { name: "disciplina_turma_turma_id_fkey", onDelete: "cascade" }),
    disciplinaId: integer("disciplina_id")
      .notNull()
      .references(() => disciplina.id, { name: "disciplina_turma_disciplina_id_fkey" }),
    quantidadeAlunos: integer("quantidade_alunos"),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    check("disciplina_turma_quantidade_alunos_check", sql`${t.quantidadeAlunos} > 0`),
    unique("disciplina_turma_turma_id_disciplina_id_key").on(t.turmaId, t.disciplinaId),
    index("disciplina_turma_disciplina_id_idx").on(t.disciplinaId),
  ],
)

/** Docentes de cada disciplina da turma. */
export const disciplinaTurmaDocente = pgTable(
  "disciplina_turma_docente",
  {
    disciplinaTurmaId: integer("disciplina_turma_id")
      .notNull()
      .references(() => disciplinaTurma.id, {
        name: "disciplina_turma_docente_disciplina_turma_id_fkey",
        onDelete: "cascade",
      }),
    docenteId: integer("docente_id")
      .notNull()
      .references(() => docente.id, { name: "disciplina_turma_docente_docente_id_fkey" }),
  },
  (t) => [
    primaryKey({ name: "disciplina_turma_docente_pkey", columns: [t.disciplinaTurmaId, t.docenteId] }),
    index("disciplina_turma_docente_docente_id_idx").on(t.docenteId),
  ],
)

/** Arquivo do horário oficial importado no semestre, numerado a partir de 1. */
export const versaoHorario = pgTable(
  "versao_horario",
  {
    id: id(),
    semestreId: integer("semestre_id")
      .notNull()
      .references(() => semestre.id, { name: "versao_horario_semestre_id_fkey" }),
    numero: integer("numero").notNull(),
    arquivo: text("arquivo").notNull(),
    formato: formatoImportacao("formato").notNull(),
    importadaEm: momento("importada_em").notNull().defaultNow(),
    importadaPor: integer("importada_por")
      .notNull()
      .references(() => usuario.id, { name: "versao_horario_importada_por_fkey" }),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    check("versao_horario_numero_check", sql`${t.numero} > 0`),
    unique("versao_horario_semestre_id_numero_key").on(t.semestreId, t.numero),
    index("versao_horario_importada_por_idx").on(t.importadaPor),
  ],
)

/**
 * Aula semanal de uma disciplina da turma: um dia da semana (1 = segunda) e as
 * faixas em `aula_faixa`. A vigência guarda as mudanças de horário no semestre.
 */
export const aula = pgTable(
  "aula",
  {
    id: id(),
    disciplinaTurmaId: integer("disciplina_turma_id")
      .notNull()
      .references(() => disciplinaTurma.id, { name: "aula_disciplina_turma_id_fkey", onDelete: "cascade" }),
    diaSemana: smallint("dia_semana").notNull(),
    /** Laboratório indicado no horário oficial; a aula não usa a sala de referência (RN32). */
    laboratorioNoHorario: text("laboratorio_no_horario"),
    versaoHorarioId: integer("versao_horario_id").references(() => versaoHorario.id, {
      name: "aula_versao_horario_id_fkey",
    }),
    vigenteDesde: date("vigente_desde").notNull(),
    vigenteAte: date("vigente_ate"),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    check("aula_dia_semana_check", sql`${t.diaSemana} between 1 and 6`),
    check("aula_check", sql`${t.vigenteAte} is null or ${t.vigenteAte} >= ${t.vigenteDesde}`),
    index("aula_disciplina_turma_id_dia_semana_idx").on(t.disciplinaTurmaId, t.diaSemana),
    index("aula_versao_horario_id_idx").on(t.versaoHorarioId),
  ],
)

/** Faixas de horário de cada aula. */
export const aulaFaixa = pgTable(
  "aula_faixa",
  {
    aulaId: integer("aula_id")
      .notNull()
      .references(() => aula.id, { name: "aula_faixa_aula_id_fkey", onDelete: "cascade" }),
    faixaHorarioId: integer("faixa_horario_id")
      .notNull()
      .references(() => faixaHorario.id, { name: "aula_faixa_faixa_horario_id_fkey" }),
  },
  (t) => [
    primaryKey({ name: "aula_faixa_pkey", columns: [t.aulaId, t.faixaHorarioId] }),
    index("aula_faixa_faixa_horario_id_idx").on(t.faixaHorarioId),
  ],
)

/**
 * Docentes da própria aula, na turma dividida em laboratórios na mesma faixa (RF021): cada grupo é
 * uma aula, com o seu laboratório e o seu docente. A aula sem linhas aqui tem os docentes da
 * disciplina da turma (`disciplina_turma_docente`).
 */
export const aulaDocente = pgTable(
  "aula_docente",
  {
    aulaId: integer("aula_id")
      .notNull()
      .references(() => aula.id, { name: "aula_docente_aula_id_fkey", onDelete: "cascade" }),
    docenteId: integer("docente_id")
      .notNull()
      .references(() => docente.id, { name: "aula_docente_docente_id_fkey" }),
  },
  (t) => [
    primaryKey({ name: "aula_docente_pkey", columns: [t.aulaId, t.docenteId] }),
    index("aula_docente_docente_id_idx").on(t.docenteId),
  ],
)

export type Curso = typeof curso.$inferSelect
export type NovoCurso = typeof curso.$inferInsert
export type Disciplina = typeof disciplina.$inferSelect
export type NovaDisciplina = typeof disciplina.$inferInsert
export type DisciplinaForaDaSala = typeof disciplinaForaDaSala.$inferSelect
export type NovaDisciplinaForaDaSala = typeof disciplinaForaDaSala.$inferInsert
export type Docente = typeof docente.$inferSelect
export type NovoDocente = typeof docente.$inferInsert
export type Turma = typeof turma.$inferSelect
export type NovaTurma = typeof turma.$inferInsert
export type DisciplinaTurma = typeof disciplinaTurma.$inferSelect
export type NovaDisciplinaTurma = typeof disciplinaTurma.$inferInsert
export type DisciplinaTurmaDocente = typeof disciplinaTurmaDocente.$inferSelect
export type NovaDisciplinaTurmaDocente = typeof disciplinaTurmaDocente.$inferInsert
export type VersaoHorario = typeof versaoHorario.$inferSelect
export type NovaVersaoHorario = typeof versaoHorario.$inferInsert
export type Aula = typeof aula.$inferSelect
export type NovaAula = typeof aula.$inferInsert
export type AulaFaixa = typeof aulaFaixa.$inferSelect
export type NovaAulaFaixa = typeof aulaFaixa.$inferInsert
export type AulaDocente = typeof aulaDocente.$inferSelect
export type NovaAulaDocente = typeof aulaDocente.$inferInsert
