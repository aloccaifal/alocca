/**
 * Área 5. Reservas (modelo lógico, seção 5).
 * Reservas recorrentes, reservas e as faixas que cada reserva ocupa.
 *
 * `reserva_faixa` copia sala, data e situação da reserva pela chave estrangeira
 * composta com `on update cascade` (B7). Assim, o índice único parcial
 * `reserva_faixa_um_uso` impede duas reservas ativas na mesma sala, data e
 * faixa (RN31) sem gatilho.
 */
import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core"

import { usuario } from "./acesso"
import { sala } from "./campus"
import { atualizadoEm, criadoEm, id, momento } from "./comum"
import { finalidade, reservaSituacao, serieTipo } from "./enums"
import { faixaHorario, semestre } from "./tempo"

/** Série que reúne reservas da mesma sala: toda semana ou em datas avulsas (RF077, RF079). */
export const reservaRecorrente = pgTable(
  "reserva_recorrente",
  {
    id: id(),
    tipo: serieTipo("tipo").notNull(),
    /** Só em `toda_semana`, como `de` e `ate`. 1 = segunda. */
    diaSemana: smallint("dia_semana"),
    de: date("de"),
    ate: date("ate"),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    check("reserva_recorrente_dia_semana_check", sql`${t.diaSemana} between 1 and 6`),
    check(
      "reserva_recorrente_check",
      sql`(${t.tipo} = 'toda_semana') = (${t.diaSemana} is not null and ${t.de} is not null and ${t.ate} is not null)`,
    ),
    check("reserva_recorrente_check1", sql`${t.ate} >= ${t.de}`),
  ],
)

/** Uso pontual de uma sala numa data, em uma ou mais faixas de horário (RF074). */
export const reserva = pgTable(
  "reserva",
  {
    id: id(),
    semestreId: integer("semestre_id")
      .notNull()
      .references(() => semestre.id, { name: "reserva_semestre_id_fkey" }),
    salaId: integer("sala_id")
      .notNull()
      .references(() => sala.id, { name: "reserva_sala_id_fkey" }),
    data: date("data").notNull(),
    /** Pessoa ou setor que pediu a reserva (RNF015). */
    responsavelNome: text("responsavel_nome").notNull(),
    responsavelVinculo: text("responsavel_vinculo").notNull(),
    /** Ramal ou e-mail do IFAL. */
    responsavelContato: text("responsavel_contato"),
    finalidade: finalidade("finalidade").notNull(),
    participantesPrevistos: integer("participantes_previstos").notNull(),
    /** Os participantes passam da capacidade e o servidor confirmou (RN39). */
    acimaCapacidadeConfirmada: boolean("acima_capacidade_confirmada").notNull().default(false),
    /** Caminho do documento de autorização (RF081). O arquivo fica fora do banco. */
    autorizacaoArquivo: text("autorizacao_arquivo"),
    reservaRecorrenteId: integer("reserva_recorrente_id").references(() => reservaRecorrente.id, {
      name: "reserva_reserva_recorrente_id_fkey",
    }),
    situacao: reservaSituacao("situacao").notNull().default("ativa"),
    motivoCancelamento: text("motivo_cancelamento"),
    canceladaEm: momento("cancelada_em"),
    canceladaPor: integer("cancelada_por").references(() => usuario.id, { name: "reserva_cancelada_por_fkey" }),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    check("reserva_participantes_previstos_check", sql`${t.participantesPrevistos} > 0`),
    // RN41: a reserva cancelada tem motivo, momento e autor do cancelamento.
    check(
      "reserva_check",
      sql`(${t.situacao} = 'cancelada') = (${t.motivoCancelamento} is not null and ${t.canceladaEm} is not null and ${t.canceladaPor} is not null)`,
    ),
    // Alvo da chave composta de reserva_faixa (B7).
    unique("reserva_id_sala_id_data_situacao_key").on(t.id, t.salaId, t.data, t.situacao),
    index("reserva_semestre_id_idx").on(t.semestreId),
    index("reserva_sala_id_data_idx").on(t.salaId, t.data).where(sql`${t.situacao} = 'ativa'`),
    index("reserva_reserva_recorrente_id_idx").on(t.reservaRecorrenteId),
    index("reserva_cancelada_por_idx").on(t.canceladaPor),
  ],
)

/** Faixas de horário ocupadas pela reserva, de qualquer turno (decisão 16). */
export const reservaFaixa = pgTable(
  "reserva_faixa",
  {
    reservaId: integer("reserva_id").notNull(),
    faixaHorarioId: integer("faixa_horario_id")
      .notNull()
      .references(() => faixaHorario.id, { name: "reserva_faixa_faixa_horario_id_fkey" }),
    /** Cópia de `reserva.sala_id`, mantida pela chave composta. */
    salaId: integer("sala_id").notNull(),
    /** Cópia de `reserva.data`. */
    data: date("data").notNull(),
    /** Cópia de `reserva.situacao`. */
    situacao: reservaSituacao("situacao").notNull(),
  },
  (t) => [
    primaryKey({ name: "reserva_faixa_pkey", columns: [t.reservaId, t.faixaHorarioId] }),
    foreignKey({
      name: "reserva_faixa_reserva_id_sala_id_data_situacao_fkey",
      columns: [t.reservaId, t.salaId, t.data, t.situacao],
      foreignColumns: [reserva.id, reserva.salaId, reserva.data, reserva.situacao],
    })
      .onUpdate("cascade")
      .onDelete("cascade"),
    // RN31: uma reserva ativa por sala, data e faixa.
    uniqueIndex("reserva_faixa_um_uso").on(t.salaId, t.data, t.faixaHorarioId).where(sql`${t.situacao} = 'ativa'`),
    index("reserva_faixa_faixa_horario_id_idx").on(t.faixaHorarioId),
  ],
)

export type ReservaRecorrente = typeof reservaRecorrente.$inferSelect
export type NovaReservaRecorrente = typeof reservaRecorrente.$inferInsert
export type Reserva = typeof reserva.$inferSelect
export type NovaReserva = typeof reserva.$inferInsert
export type ReservaFaixa = typeof reservaFaixa.$inferSelect
export type NovaReservaFaixa = typeof reservaFaixa.$inferInsert
